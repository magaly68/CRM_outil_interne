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

// Jeton exclusivement réservé aux tests

const TOKEN = "a".repeat(64);

const AUTH = {
  Authorization: "Bearer " + TOKEN
};

// Environnement de test

async function setup(t, enabled = true) {
  const db = openDatabase(":memory:");

  const contacts =
    createContactRepository(db);

  const contact = contacts.createContact({
    name: "Client fictif",
    email: "test@example.invalid"
  });

  const server = createServer(
    enabled
      ? { contacts, token: TOKEN }
      : {}
  );

  const ready = once(server, "listening");

  server.listen(0, HOST);

  await ready;

  t.after(async () => {
    try {
      await new Promise((resolve, reject) => {
        server.close(error =>
          error ? reject(error) : resolve()
        );
      });
    } finally {
      db.close();
    }
  });

  return {
    url:
      "http://" +
      HOST +
      ":" +
      server.address().port,

    contact
  };
}

// TEST 1 : API désactivée

test("L'API est désactivée sans configuration", async (t) => {
  const app = await setup(t, false);

  const res = await fetch(
    app.url + "/api/contacts"
  );

  assert.equal(res.status, 503);

  await res.text();
});

// TEST 2 : jeton absent

test("Un jeton absent est refusé", async (t) => {
  const app = await setup(t);

  const res = await fetch(
    app.url + "/api/contacts"
  );

  assert.equal(res.status, 401);

  assert.equal(
    res.headers.get("www-authenticate"),
    "Bearer"
  );

  await res.text();
});

// TEST 3 : jeton incorrect

test("Un jeton incorrect est refusé", async (t) => {
  const app = await setup(t);

  const res = await fetch(
    app.url + "/api/contacts",
    {
      headers: {
        Authorization:
          "Bearer " + "b".repeat(64)
      },
    }
  );

  assert.equal(res.status, 401);

  await res.text();
});

// TEST 4 : lecture authentifiée

test("L'accès authentifié retourne les contacts fictifs", async (t) => {
  const app = await setup(t);

  const res = await fetch(
    app.url + "/api/contacts",
    { headers: AUTH }
  );

  assert.equal(res.status, 200);

  assert.deepEqual(
    await res.json(),
    [app.contact]
  );

  assert.equal(
    res.headers.get("cache-control"),
    "no-store"
  );
});

// TEST 5 : lecture d'un contact

test("Un contact est accessible par son identifiant", async (t) => {
  const app = await setup(t);

  const res = await fetch(
    app.url +
    "/api/contacts/" +
    app.contact.id,
    { headers: AUTH }
  );

  assert.equal(res.status, 200);

  assert.deepEqual(
    await res.json(),
    app.contact
  );
});

// TEST 6 : identifiant invalide

test("Un identifiant invalide est refusé", async (t) => {
  const app = await setup(t);

  for (const id of [
    "0",
    "-1",
    "abc",
    "9007199254740992"
  ]) {
    const res = await fetch(
      app.url + "/api/contacts/" + id,
      { headers: AUTH }
    );

    assert.equal(res.status, 400);

    await res.text();
  }
});

// TEST 7 : contact inexistant

test("Un contact absent renvoie 404", async (t) => {
  const app = await setup(t);

  const res = await fetch(
    app.url + "/api/contacts/999",
    { headers: AUTH }
  );

  assert.equal(res.status, 404);

  await res.text();
});

// TEST 8 : méthodes non autorisées

test("Les méthodes d'écriture restent interdites", async (t) => {
  const app = await setup(t);

  for (const method of [
    "POST",
    "PATCH",
    "DELETE"
  ]) {
    const res = await fetch(
      app.url + "/api/contacts",
      {
        headers: AUTH,
        method
      }
    );

    assert.equal(res.status, 405);

    assert.equal(
      res.headers.get("allow"),
      "GET"
    );

    await res.text();
  }
});

// TEST 9 : origine extérieure

test("Une origine extérieure est refusée", async (t) => {
  const app = await setup(t);

  const res = await fetch(
    app.url + "/api/contacts",
    {
      headers: {
        ...AUTH,
        Origin: "https://example.invalid"
      },
    }
  );

  assert.equal(res.status, 403);

  assert.equal(
    res.headers.get(
      "access-control-allow-origin"
    ),
    null
  );

  await res.text();
});

// TEST 10 : hôte non autorisé

test("Un en-tête Host extérieur est refusé", async (t) => {
  const app = await setup(t);

  const http = require("node:http");

  const status = await new Promise(
    (resolve, reject) => {
      http.get(
        app.url + "/api/contacts",
        {
          headers: {
            ...AUTH,
            Host: "example.invalid"
          },
        },
        res => {
          res.resume();

          res.on("end", () =>
            resolve(res.statusCode)
          );
        }
      ).on("error", reject);
    }
  );

  assert.equal(status, 403);
});