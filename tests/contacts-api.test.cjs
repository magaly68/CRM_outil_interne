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
test("Les méthodes HTTP non autorisées restent interdites", async (t) => {
  const app = await setup(t);

  for (const method of [
    "PUT",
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
      "GET, POST"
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

// Fonction utilitaire pour les requêtes d'écriture

async function write(
  app,
  method,
  route,
  data,
  headers = AUTH
) {
  const options = {
    method,
    headers: { ...headers }
  };

  if (data !== undefined) {
    options.headers["Content-Type"] =
      "application/json";

    options.body = JSON.stringify(data);
  }

  return fetch(
    app.url + route,
    options
  );
}

// TEST 11 : Création

test("POST crée un contact et retourne son adresse", async (t) => {
  const app = await setup(t);

  const res = await write(
    app,
    "POST",
    "/api/contacts",
    { name: "Nouveau contact fictif" }
  );

  assert.equal(res.status, 201);

  const contact = await res.json();

  assert.equal(
    contact.name,
    "Nouveau contact fictif"
  );

  assert.equal(
    res.headers.get("location"),
    "/api/contacts/" + contact.id
  );

  const read = await fetch(
    app.url + res.headers.get("location"),
    { headers: AUTH }
  );

  assert.deepEqual(
    await read.json(),
    contact
  );
});

// TEST 12 : Modification

test("PATCH modifie uniquement les champs demandés", async (t) => {
  const app = await setup(t);

  const route =
    "/api/contacts/" + app.contact.id;

  const res = await write(
    app,
    "PATCH",
    route,
    {
      company: "Entreprise fictive"
    }
  );

  assert.equal(res.status, 200);

  const updated = await res.json();

  assert.equal(
    updated.company,
    "Entreprise fictive"
  );

  assert.equal(
    updated.name,
    app.contact.name
  );

  assert.equal(
    updated.email,
    app.contact.email
  );
});

// TEST 13 : Suppression

test("DELETE supprime le contact et retourne 204", async (t) => {
  const app = await setup(t);

  const route =
    "/api/contacts/" + app.contact.id;

  const res = await write(
    app,
    "DELETE",
    route
  );

  assert.equal(res.status, 204);

  assert.equal(
    await res.text(),
    ""
  );

  const read = await fetch(
    app.url + route,
    { headers: AUTH }
  );

  assert.equal(read.status, 404);

  await read.text();
});

// TEST 14 : JSON invalide

test("Un JSON invalide ou non objet est refusé", async (t) => {
  const app = await setup(t);

  for (const body of [
    "{",
    "null",
    "[]",
    "123"
  ]) {
    const res = await fetch(
      app.url + "/api/contacts",
      {
        method: "POST",
        headers: {
          ...AUTH,
          "Content-Type": "application/json"
        },
        body
      }
    );

    assert.equal(res.status, 400);

    await res.text();
  }
});

// TEST 15 : Format interdit

test("Un type de contenu non autorisé est refusé", async (t) => {
  const app = await setup(t);

  for (const headers of [
    {
      ...AUTH,
      "Content-Type": "text/plain"
    },
    {
      ...AUTH,
      "Content-Type": "application/json",
      "Content-Encoding": "gzip"
    },
  ]) {
    const res = await fetch(
      app.url + "/api/contacts",
      {
        method: "POST",
        headers,
        body: '{"name":"Fictif"}'
      }
    );

    assert.equal(res.status, 415);

    await res.text();
  }
});

// TEST 16 : Taille maximale

test("Une requête dépassant 16 Kio est refusée", async (t) => {
  const app = await setup(t);

  const res = await write(
    app,
    "POST",
    "/api/contacts",
    {
      name: "x".repeat(17000)
    }
  );

  assert.equal(res.status, 413);

  await res.text();
});

// TEST 17 : Validation métier

test("Les données métier invalides sont refusées sans création", async (t) => {
  const app = await setup(t);

  for (const data of [
    { name: "" },
    { name: "Fictif", id: 45 },
    { name: "Fictif", email: "invalide" }
  ]) {
    const res = await write(
      app,
      "POST",
      "/api/contacts",
      data
    );

    assert.equal(res.status, 400);

    await res.text();
  }

  const read = await fetch(
    app.url + "/api/contacts",
    { headers: AUTH }
  );

  assert.deepEqual(
    await read.json(),
    [app.contact]
  );
});

// TEST 18 : Contact inexistant

test("La modification et la suppression d'un contact absent renvoient 404", async (t) => {
  const app = await setup(t);

  const patch = await write(
    app,
    "PATCH",
    "/api/contacts/999",
    { name: "Fictif" }
  );

  assert.equal(patch.status, 404);

  await patch.text();

  const remove = await write(
    app,
    "DELETE",
    "/api/contacts/999"
  );

  assert.equal(remove.status, 404);

  await remove.text();
});

// TEST 19 : Écriture sans authentification

test("Les opérations d'écriture sans jeton sont refusées", async (t) => {
  const app = await setup(t);

  const route =
    "/api/contacts/" + app.contact.id;

  for (const [method, target, data] of [
    [
      "POST",
      "/api/contacts",
      { name: "Fictif" }
    ],
    [
      "PATCH",
      route,
      { name: "Fictif" }
    ],
    [
      "DELETE",
      route,
      undefined
    ],
  ]) {
    const res = await write(
      app,
      method,
      target,
      data,
      {}
    );

    assert.equal(res.status, 401);

    await res.text();
  }

  const read = await fetch(
    app.url + "/api/contacts",
    { headers: AUTH }
  );

  assert.deepEqual(
    await read.json(),
    [app.contact]
  );
});

// TEST 20 : Origine extérieure

test("Les opérations d'écriture depuis une origine extérieure sont refusées", async (t) => {
  const app = await setup(t);

  const res = await write(
    app,
    "POST",
    "/api/contacts",
    { name: "Fictif" },
    {
      ...AUTH,
      Origin: "https://example.invalid"
    }
  );

  assert.equal(res.status, 403);

  await res.text();

  const read = await fetch(
    app.url + "/api/contacts",
    { headers: AUTH }
  );

  assert.deepEqual(
    await read.json(),
    [app.contact]
  );
});