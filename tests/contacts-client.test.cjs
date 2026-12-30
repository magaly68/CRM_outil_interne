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

// ==================================================
// DONNEES FICTIVES
// ==================================================

const TOKEN = "a".repeat(64);

const contact = {
  id: 1,
  name: "Contact fictif",
  company: "",
  email: "test@example.invalid",
  phone: "0000000000",
};

// ==================================================
// OUTILS DE TEST
// ==================================================

function json(data, status = 200) {
  return new Response(
    JSON.stringify(data),
    {
      status,
      headers: {
        "Content-Type":
          "application/json; charset=utf-8"
      },
    }
  );
}

async function setup(
  response,
  getToken = () => TOKEN
) {

  const {
    createContactsClient,
    ApiError
  } = await import(
    "../client/contacts-api.mjs"
  );

  const calls = [];

  const client = createContactsClient({
    getToken,

    fetchImpl: async (url, options) => {
      calls.push({
        url,
        options
      });

      return typeof response === "function"
        ? response()
        : response;
    },
  });

  return {
    client,
    calls,
    ApiError
  };
}

// ==================================================
// TEST 1 : LISTE DES CONTACTS
// ==================================================

test("GET charge les contacts avec les en-têtes attendus", async () => {
  const {
    client,
    calls
  } = await setup(json([contact]));

  assert.deepEqual(
    await client.listContacts(),
    [contact]
  );

  assert.equal(
    calls[0].url,
    "/api/contacts"
  );

  assert.equal(
    calls[0].options.method,
    "GET"
  );

  assert.equal(
    calls[0].options.headers.Authorization,
    "Bearer " + TOKEN
  );

  assert.equal(
    calls[0].options.cache,
    "no-store"
  );

  assert.equal(
    calls[0].options.redirect,
    "error"
  );

  assert.equal(
    calls[0].options.credentials,
    "omit"
  );
});

// ==================================================
// TEST 2 : LECTURE D'UN CONTACT
// ==================================================

test("GET récupère un contact par identifiant", async () => {
  const {
    client,
    calls
  } = await setup(json(contact));

  assert.deepEqual(
    await client.getContact(1),
    contact
  );

  assert.equal(
    calls[0].url,
    "/api/contacts/1"
  );
});

// ==================================================
// TEST 3 : CREATION
// ==================================================

test("POST transmet le contact au format JSON", async () => {
  const {
    client,
    calls
  } = await setup(
    json(contact, 201)
  );

  assert.deepEqual(
    await client.createContact({
      name: contact.name
    }),
    contact
  );

  assert.equal(
    calls[0].options.method,
    "POST"
  );

  assert.equal(
    calls[0].options.headers["Content-Type"],
    "application/json"
  );

  assert.deepEqual(
    JSON.parse(calls[0].options.body),
    { name: contact.name }
  );
});

// ==================================================
// TEST 4 : MODIFICATION
// ==================================================

test("PATCH transmet uniquement les champs demandés", async () => {
  const updated = {
    ...contact,
    company: "Entreprise fictive"
  };

  const {
    client,
    calls
  } = await setup(json(updated));

  assert.deepEqual(
    await client.updateContact(1, {
      company: updated.company
    }),
    updated
  );

  assert.equal(
    calls[0].options.method,
    "PATCH"
  );

  assert.equal(
    calls[0].url,
    "/api/contacts/1"
  );

  assert.deepEqual(
    JSON.parse(calls[0].options.body),
    { company: updated.company }
  );
});

// ==================================================
// TEST 5 : SUPPRESSION
// ==================================================

test("DELETE accepte une réponse 204 sans JSON", async () => {
  const {
    client,
    calls
  } = await setup(
    new Response(null, {
      status: 204
    })
  );

  assert.equal(
    await client.deleteContact(1),
    undefined
  );

  assert.equal(
    calls[0].options.method,
    "DELETE"
  );

  assert.equal(
    calls[0].url,
    "/api/contacts/1"
  );

  assert.equal(
    calls[0].options.body,
    undefined
  );
});

// ==================================================
// TEST 6 : IDENTIFIANT INVALIDE
// ==================================================

test("Les identifiants invalides sont refusés avant tout appel", async () => {
  const {
    client,
    calls
  } = await setup(null);

  for (const id of [
    0,
    -1,
    1.5,
    "1",
    "../health",
    null
  ]) {
    await assert.rejects(
      () => client.getContact(id),
      TypeError
    );
  }

  assert.equal(calls.length, 0);
});

// ==================================================
// TEST 7 : AUTHENTIFICATION
// ==================================================

test("Un jeton absent ou invalide interdit tout appel", async () => {
  for (const token of [
    "",
    null,
    "invalide"
  ]) {
    const {
      client,
      calls,
      ApiError
    } = await setup(
      null,
      () => token
    );

    await assert.rejects(
      () => client.listContacts(),
      ApiError
    );

    assert.equal(calls.length, 0);
  }
});

// ==================================================
// TEST 8 : ERREURS HTTP
// ==================================================

test("Les erreurs HTTP conservent leur statut", async () => {
  for (const status of [
    400,
    401,
    403,
    404,
    405,
    413,
    415,
    500,
    503
  ]) {
    const {
      client,
      ApiError
    } = await setup(
      json({
        error: "Erreur fictive"
      }, status)
    );

    await assert.rejects(
      () => client.listContacts(),
      error =>
        error instanceof ApiError &&
        error.status === status
    );
  }
});

// ==================================================
// TEST 9 : JSON INVALIDE
// ==================================================

test("Une réponse non JSON ou illisible est refusée", async () => {
  for (const response of [
    new Response("<html></html>", {
      status: 200,
      headers: {
        "Content-Type": "text/html"
      }
    }),

    new Response("{", {
      status: 200,
      headers: {
        "Content-Type": "application/json"
      }
    })
  ]) {
    const {
      client,
      ApiError
    } = await setup(response);

    await assert.rejects(
      () => client.listContacts(),
      ApiError
    );
  }
});

// ==================================================
// TEST 10 : STRUCTURE INVALIDE
// ==================================================

test("Une structure de réponse inattendue est refusée", async () => {
  const {
    client,
    ApiError
  } = await setup(
    json([{ id: 1 }])
  );

  await assert.rejects(
    () => client.listContacts(),
    ApiError
  );
});

// ==================================================
// TEST 11 : ERREUR RESEAU
// ==================================================

test("Une erreur réseau ne déclenche pas de nouvel essai", async () => {
  const {
    client,
    calls,
    ApiError
  } = await setup(() => {
    throw new Error(
      "Panne réseau simulée"
    );
  });

  await assert.rejects(
    () => client.createContact({
      name: "Fictif"
    }),
    error =>
      error instanceof ApiError &&
      error.status === 0
  );

  assert.equal(calls.length, 1);
});

// ==================================================
// TEST 12 : INTEGRATION HTTP ET SQLITE
// ==================================================

test("Le client effectue un cycle CRUD réel via HTTP et SQLite", async (t) => {
  const {
    createContactsClient
  } = await import(
    "../client/contacts-api.mjs"
  );

  const db = openDatabase(":memory:");

  const contacts =
    createContactRepository(db);

  const server = createServer({
    contacts,
    token: TOKEN
  });

  const ready = once(
    server,
    "listening"
  );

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

  const client = createContactsClient({
    getToken: () => TOKEN,

    fetchImpl: (url, options) =>
      fetch(baseUrl + url, options),
  });

  // Liste initiale

  assert.deepEqual(
    await client.listContacts(),
    []
  );

  // Création

  const created =
    await client.createContact({
      name: "Contact fictif"
    });

  // Lecture

  assert.deepEqual(
    await client.getContact(created.id),
    created
  );

  // Modification

  const updated =
    await client.updateContact(
      created.id,
      {
        company: "Entreprise fictive"
      }
    );

  assert.equal(
    updated.company,
    "Entreprise fictive"
  );

  assert.deepEqual(
    await client.listContacts(),
    [updated]
  );

  // Suppression

  await client.deleteContact(created.id);

  assert.deepEqual(
    await client.listContacts(),
    []
  );
});