const { test } = require("node:test");
const assert = require("node:assert/strict");
const { mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");

const { DatabaseSync } = require("node:sqlite");

const {
  openDatabase,
  migrate
} = require("../server/database.cjs");

// Base de test en mémoire

function memory(t) {
  const db = openDatabase(":memory:");

  t.after(() => db.close());

  return db;
}

// ==================================================
// TEST 1 : INITIALISATION
// ==================================================

test("SQLite initialise le schéma des contacts sans données", (t) => {
  const db = memory(t);

  const version = db
    .prepare("PRAGMA user_version")
    .get().user_version;

  assert.equal(version, 1);

  const columns = db
    .prepare("PRAGMA table_info(contacts)")
    .all();

  assert.deepEqual(
    columns.map(column => column.name),
    ["id", "name", "company", "email", "phone"]
  );

  assert.equal(
    db.prepare(
      "SELECT COUNT(*) AS total FROM contacts"
    ).get().total,
    0
  );
});

// ==================================================
// TEST 2 : CLES ETRANGERES
// ==================================================

test("Les clés étrangères sont activées", (t) => {
  const db = memory(t);

  assert.equal(
    db.prepare(
      "PRAGMA foreign_keys"
    ).get().foreign_keys,
    1
  );
});

// ==================================================
// TEST 3 : REQUETES PREPAREES
// ==================================================

test("Une requête préparée conserve les valeurs comme données", (t) => {
  const db = memory(t);

  const name =
    "Client fictif ' ; DROP TABLE contacts; --";

  const result = db.prepare(`
    INSERT INTO contacts (
      name,
      company,
      email,
      phone
    )
    VALUES (?, ?, ?, ?)
  `).run(
    name,
    "Entreprise fictive",
    "test@example.invalid",
    "0000000000"
  );

  assert.equal(result.changes, 1);

  const contact = db.prepare(
    "SELECT * FROM contacts WHERE id = ?"
  ).get(result.lastInsertRowid);

  assert.equal(contact.name, name);

  assert.equal(
    contact.email,
    "test@example.invalid"
  );

  assert.equal(
    contact.phone,
    "0000000000"
  );
});

// ==================================================
// TEST 4 : VALIDATION DU NOM
// ==================================================

test("Les noms vides ou absents sont refusés", (t) => {
  const db = memory(t);

  const insert = db.prepare(
    "INSERT INTO contacts (name) VALUES (?)"
  );

  for (const name of ["", "   ", null]) {
    assert.throws(() => insert.run(name));
  }

  assert.equal(
    db.prepare(
      "SELECT COUNT(*) AS total FROM contacts"
    ).get().total,
    0
  );
});

// ==================================================
// TEST 5 : CHAMPS FACULTATIFS
// ==================================================

test("Les champs facultatifs ont des valeurs compatibles avec le frontend", (t) => {
  const db = memory(t);

  db.prepare(
    "INSERT INTO contacts (name) VALUES (?)"
  ).run("Client fictif");

  const row = db.prepare(
    "SELECT * FROM contacts"
  ).get();

  assert.equal(row.company, "");
  assert.equal(row.email, "");
  assert.equal(row.phone, "");
});

// ==================================================
// TEST 6 : PERSISTANCE DES DONNEES
// ==================================================

test("La base temporaire conserve les contacts après fermeture", () => {
  const directory = mkdtempSync(
    path.join(tmpdir(), "claircrm-test-")
  );

  const file = path.join(
    directory,
    "test.sqlite"
  );

  let db;

  try {
    db = openDatabase(file);

    db.prepare(
      "INSERT INTO contacts (name) VALUES (?)"
    ).run("Client fictif");

    db.close();
    db = undefined;

    // Réouverture de la base

    db = openDatabase(file);

    assert.equal(
      db.prepare(
        "SELECT name FROM contacts"
      ).get().name,
      "Client fictif"
    );

    assert.equal(
      db.prepare(
        "SELECT COUNT(*) AS total FROM contacts"
      ).get().total,
      1
    );

    assert.equal(
      db.prepare(
        "PRAGMA user_version"
      ).get().user_version,
      1
    );
  } finally {
    if (db) db.close();

    rmSync(directory, {
      recursive: true,
      force: true
    });
  }
});

// ==================================================
// TEST 7 : VERSION INCOMPATIBLE
// ==================================================

test("Une version de schéma plus récente est refusée", (t) => {
  const db = new DatabaseSync(":memory:");

  t.after(() => db.close());

  db.exec("PRAGMA user_version = 99");

  assert.throws(
    () => migrate(db),
    /Version de base/
  );

  assert.equal(
    db.prepare(
      "PRAGMA user_version"
    ).get().user_version,
    99
  );
});

// ==================================================
// TEST 8 : ECHEC DE MIGRATION
// ==================================================

test("Une migration incompatible ne modifie pas le schéma existant", (t) => {
  const db = new DatabaseSync(":memory:");

  t.after(() => db.close());

  db.exec(`
    CREATE TABLE contacts (
      id INTEGER PRIMARY KEY
    )
  `);

  db.exec(
    "INSERT INTO contacts (id) VALUES (42)"
  );

  assert.throws(() => migrate(db));

  assert.equal(
    db.prepare(
      "PRAGMA user_version"
    ).get().user_version,
    0
  );

  assert.equal(
    db.prepare(
      "SELECT id FROM contacts"
    ).get().id,
    42
  );
});
