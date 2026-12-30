const { test } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");

const {
  createServer,
  HOST
} = require("../server/index.cjs");

const {
  openDatabase
} = require("../server/database.cjs");

const {
  createContactRepository
} = require("../server/contacts.cjs");

const {
  SESSION_SECONDS
} = require("../server/session.cjs");

// Jeton exclusivement réservé aux tests

const TOKEN = "a".repeat(64);

// ==================================================
// ENVIRONNEMENT DE TEST
// ==================================================

async function setup(t, enabled = true) {
  const db = openDatabase(":memory:");

  const contacts =
    createContactRepository(db);

  let time = Date.now();

  const server = createServer(
    enabled
      ? {
          contacts,
          token: TOKEN,
          sessionNow: () => time,
        }
      : {}
  );

  const ready = once(server, "listening");

  server.listen(0, HOST);

  await ready;

  t.after(async () => {
    try {
      await new Promise(
        (resolve, reject) => {
          server.close(error =>
            error
              ? reject(error)
              : resolve()
          );
        }
      );
    } finally {
      db.close();
    }
  });

  const baseUrl =
    "http://" +
    HOST +
    ":" +
    server.address().port;

  return {
    url: baseUrl,

    advance(ms) {
      time += ms;
    },

    async login(
      token = TOKEN,
      origin = baseUrl
    ) {
      return fetch(
        baseUrl + "/api/session",
        {
          method: "POST",
          headers: {
            Authorization: "Bearer " + token,
            Origin: origin,
          },
        }
      );
    },
  };
}

async function cookieFor(app) {
  const res = await app.login();

  assert.equal(res.status, 200);

  const cookie = res.headers.get("set-cookie");

  assert.ok(cookie);

  await res.text();

  return cookie.split(";")[0];
}

// ==================================================
// TEST 1 : CREATION DE SESSION
// ==================================================

test("La connexion crée un cookie de session temporaire", async (t) => {
  const app = await setup(t);

  const res = await app.login();

  assert.equal(res.status, 200);

  const cookie = res.headers.get("set-cookie");

  assert.match(
    cookie,
    /^claircrm_session=[a-f0-9]{64};/
  );

  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Strict/);
  assert.match(cookie, /Max-Age=1800/);
  assert.match(cookie, /Path=\/api/);

  assert.equal(
    res.headers.get("cache-control"),
    "no-store"
  );

  assert.deepEqual(
    await res.json(),
    { authenticated: true }
  );
});

// ==================================================
// TEST 2 : SESSION DESACTIVEE
// ==================================================

test("La session reste désactivée sans configuration", async (t) => {
  const app = await setup(t, false);

  const res = await app.login();

  assert.equal(res.status, 503);

  assert.equal(
    res.headers.get("set-cookie"),
    null
  );

  await res.text();
});

// ==================================================
// TEST 3 : JETON INCORRECT
// ==================================================

test("Un jeton de connexion incorrect est refusé", async (t) => {
  const app = await setup(t);

  const res = await app.login(
    "b".repeat(64)
  );

  assert.equal(res.status, 401);

  assert.equal(
    res.headers.get("set-cookie"),
    null
  );

  await res.text();
});

// ==================================================
// TEST 4 : ORIGINE INTERDITE
// ==================================================

test("Une connexion sans origine ou depuis une origine externe est refusée", async (t) => {
  const app = await setup(t);

  const res = await app.login(
    TOKEN,
    "https://example.invalid"
  );

  assert.equal(res.status, 403);

  await res.text();

  const missing = await fetch(
    app.url + "/api/session",
    {
      method: "POST",
      headers: {
        Authorization: "Bearer " + TOKEN
      },
    }
  );

  assert.equal(missing.status, 403);

  await missing.text();
});

// ==================================================
// TEST 5 : VERIFICATION DE SESSION
// ==================================================

test("La session permet de vérifier son authentification", async (t) => {
  const app = await setup(t);

  const cookie = await cookieFor(app);

  const res = await fetch(
    app.url + "/api/session",
    {
      headers: {
        Cookie: cookie
      }
    }
  );

  assert.equal(res.status, 200);

  assert.deepEqual(
    await res.json(),
    { authenticated: true }
  );
});

// ==================================================
// TEST 6 : LECTURE DES CONTACTS
// ==================================================

test("La session permet de lire les contacts sans jeton Bearer", async (t) => {
  const app = await setup(t);

  const cookie = await cookieFor(app);

  const res = await fetch(
    app.url + "/api/contacts",
    {
      headers: {
        Cookie: cookie
      }
    }
  );

  assert.equal(res.status, 200);

  assert.deepEqual(
    await res.json(),
    []
  );
});

// ==================================================
// TEST 7 : SESSION INVALIDE
// ==================================================

test("Une session absente ou incorrecte ne donne aucun accès", async (t) => {
  const app = await setup(t);

  await cookieFor(app);

  for (const headers of [
    {},
    {
      Cookie:
        "claircrm_session=" + "0".repeat(64)
    }
  ]) {
    const res = await fetch(
      app.url + "/api/contacts",
      { headers }
    );

    assert.equal(res.status, 401);

    await res.text();
  }
});

// ==================================================
// TEST 8 : ECRITURE AUTORISEE
// ==================================================

test("Une écriture avec session et origine locale est autorisée", async (t) => {
  const app = await setup(t);

  const cookie = await cookieFor(app);

  const res = await fetch(
    app.url + "/api/contacts",
    {
      method: "POST",

      headers: {
        Cookie: cookie,
        Origin: app.url,
        "Content-Type": "application/json"
      },

      body: JSON.stringify({
        name: "Contact fictif"
      }),
    }
  );

  assert.equal(res.status, 201);

  assert.equal(
    (await res.json()).name,
    "Contact fictif"
  );
});

// ==================================================
// TEST 9 : PROTECTION DES ECRITURES
// ==================================================

test("Une écriture avec session sans origine locale est refusée", async (t) => {
  const app = await setup(t);

  const cookie = await cookieFor(app);

  for (const origin of [
    undefined,
    "http://127.0.0.1:9999"
  ]) {
    const headers = {
      Cookie: cookie,
      "Content-Type": "application/json"
    };

    if (origin) {
      headers.Origin = origin;
    }

    const res = await fetch(
      app.url + "/api/contacts",
      {
        method: "POST",
        headers,
        body: JSON.stringify({
          name: "Fictif"
        }),
      }
    );

    assert.ok(
      [401, 403].includes(res.status)
    );

    await res.text();
  }

  const read = await fetch(
    app.url + "/api/contacts",
    {
      headers: {
        Cookie: cookie
      }
    }
  );

  assert.deepEqual(
    await read.json(),
    []
  );
});

// ==================================================
// TEST 10 : DECONNEXION
// ==================================================

test("La déconnexion invalide la session et efface le cookie", async (t) => {
  const app = await setup(t);

  const cookie = await cookieFor(app);

  const res = await fetch(
    app.url + "/api/session",
    {
      method: "DELETE",
      headers: {
        Cookie: cookie,
        Origin: app.url
      },
    }
  );

  assert.equal(res.status, 204);

  assert.match(
    res.headers.get("set-cookie"),
    /Max-Age=0/
  );

  const read = await fetch(
    app.url + "/api/contacts",
    {
      headers: {
        Cookie: cookie
      }
    }
  );

  assert.equal(read.status, 401);

  await read.text();
});

// ==================================================
// TEST 11 : EXPIRATION
// ==================================================

test("Une session expirée est refusée", async (t) => {
  const app = await setup(t);

  const cookie = await cookieFor(app);

  app.advance(
    SESSION_SECONDS * 1000
  );

  const res = await fetch(
    app.url + "/api/contacts",
    {
      headers: {
        Cookie: cookie
      }
    }
  );

  assert.equal(res.status, 401);

  await res.text();
});

// ==================================================
// TEST 12 : RENOUVELLEMENT
// ==================================================

test("Une nouvelle connexion invalide l'ancienne session", async (t) => {
  const app = await setup(t);

  const first = await cookieFor(app);
  const second = await cookieFor(app);

  assert.notEqual(first, second);

  const res = await fetch(
    app.url + "/api/contacts",
    {
      headers: {
        Cookie: first
      }
    }
  );

  assert.equal(res.status, 401);

  await res.text();

  const valid = await fetch(
    app.url + "/api/contacts",
    {
      headers: {
        Cookie: second
      }
    }
  );

  assert.equal(valid.status, 200);

  await valid.text();
});