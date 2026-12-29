const { test } = require("node:test");
const assert = require("node:assert/strict");

const {
  openDatabase
} = require("../server/database.cjs");

const {
  createContactRepository,
  ValidationError
} = require("../server/contacts.cjs");

// Environnement isolé

function setup(t) {
  const db = openDatabase(":memory:");

  t.after(() => db.close());

  return createContactRepository(db);
}

// Données exclusivement fictives

const fixture = {
  name: "Client fictif",
  company: "Entreprise fictive",
  email: "test@example.invalid",
  phone: "0000000000",
};

// TEST 1 : liste vide

test("La liste des contacts est initialement vide", (t) => {
  const contacts = setup(t);

  assert.deepEqual(
    contacts.listContacts(),
    []
  );
});

// TEST 2 : création et lecture

test("Un contact est créé avec un identifiant unique", (t) => {
  const contacts = setup(t);

  const a = contacts.createContact(fixture);

  const b = contacts.createContact({
    name: "Second contact fictif"
  });

  assert.ok(a.id > 0);
  assert.notEqual(a.id, b.id);

  assert.deepEqual(
    contacts.getContact(a.id),
    a
  );

  assert.deepEqual(
    contacts.listContacts(),
    [a, b]
  );

  assert.equal(a.phone, "0000000000");
});

// TEST 3 : nettoyage des champs

test("Les espaces superflus sont retirés et les champs facultatifs sont vides", (t) => {
  const contacts = setup(t);

  const row = contacts.createContact({
    name: "  Contact fictif  "
  });

  assert.deepEqual(row, {
    id: row.id,
    name: "Contact fictif",
    company: "",
    email: "",
    phone: "",
  });
});

// TEST 4 : validation du nom

test("Un nom manquant ou vide est refusé", (t) => {
  const contacts = setup(t);

  for (const input of [
    {},
    { name: "" },
    { name: "   " },
    { name: null }
  ]) {
    assert.throws(
      () => contacts.createContact(input),
      ValidationError
    );
  }

  assert.deepEqual(
    contacts.listContacts(),
    []
  );
});

// TEST 5 : validation de l'email

test("Une adresse électronique invalide est refusée", (t) => {
  const contacts = setup(t);

  assert.throws(
    () => contacts.createContact({
      ...fixture,
      email: "invalide"
    }),
    ValidationError
  );

  const row = contacts.createContact({
    ...fixture,
    email: ""
  });

  assert.equal(row.email, "");
});

// TEST 6 : validation des longueurs et types

test("Les valeurs trop longues ou de type incorrect sont refusées", (t) => {
  const contacts = setup(t);

  for (const input of [
    {
      ...fixture,
      name: "a".repeat(201)
    },
    {
      ...fixture,
      phone: 123
    },
    {
      ...fixture,
      company: "Nom\ninterdit"
    },
  ]) {
    assert.throws(
      () => contacts.createContact(input),
      ValidationError
    );
  }
});

// TEST 7 : champs non autorisés

test("Les champs inconnus ne peuvent pas être enregistrés", (t) => {
  const contacts = setup(t);

  assert.throws(
    () => contacts.createContact({
      ...fixture,
      id: 99
    }),
    ValidationError
  );

  assert.deepEqual(
    contacts.listContacts(),
    []
  );
});

// TEST 8 : identifiants invalides

test("Les identifiants invalides sont refusés", (t) => {
  const contacts = setup(t);

  for (const id of [
    0,
    -1,
    1.5,
    "1",
    null,
    Infinity
  ]) {
    assert.throws(
      () => contacts.getContact(id),
      ValidationError
    );
  }
});

// TEST 9 : modification partielle

test("Une modification partielle conserve les autres champs", (t) => {
  const contacts = setup(t);

  const row = contacts.createContact(fixture);

  const updated = contacts.updateContact(
    row.id,
    {
      company: "Nouvelle entreprise fictive",
      phone: ""
    }
  );

  assert.equal(
    updated.company,
    "Nouvelle entreprise fictive"
  );

  assert.equal(updated.phone, "");
  assert.equal(updated.name, row.name);
  assert.equal(updated.email, row.email);

  assert.deepEqual(
    contacts.getContact(row.id),
    updated
  );

  assert.throws(
    () => contacts.updateContact(
      row.id,
      { name: "" }
    ),
    ValidationError
  );

  assert.deepEqual(
    contacts.getContact(row.id),
    updated
  );
});

// TEST 10 : contact inexistant

test("Un contact inexistant ne déclenche aucune modification", (t) => {
  const contacts = setup(t);

  assert.equal(
    contacts.getContact(999),
    null
  );

  assert.equal(
    contacts.updateContact(
      999,
      { name: "Fictif" }
    ),
    null
  );

  assert.equal(
    contacts.deleteContact(999),
    false
  );
});

// TEST 11 : suppression

test("La suppression retire le contact sans réutiliser son identifiant", (t) => {
  const contacts = setup(t);

  const row = contacts.createContact(fixture);

  assert.equal(
    contacts.deleteContact(row.id),
    true
  );

  assert.equal(
    contacts.getContact(row.id),
    null
  );

  assert.deepEqual(
    contacts.listContacts(),
    []
  );

  assert.equal(
    contacts.deleteContact(row.id),
    false
  );

  assert.ok(
    contacts.createContact(fixture).id > row.id
  );
});

// TEST 12 : protection des requêtes

test("Les chaînes SQL et HTML sont conservées comme données", (t) => {
  const contacts = setup(t);

  const name =
    "Fictif '); DROP TABLE contacts; --";

  const company =
    "<b>Entreprise fictive</b>";

  const row = contacts.createContact({
    name,
    company
  });

  assert.equal(row.name, name);
  assert.equal(row.company, company);

  assert.equal(
    contacts.listContacts().length,
    1
  );
});