// ==================================================
// LIMITES DES CHAMPS
// ==================================================

const LIMITS = {
  name: 200,
  company: 200,
  email: 254,
  phone: 50,
};

// ==================================================
// ERREURS DE VALIDATION
// ==================================================

class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = "ValidationError";
  }
}

// ==================================================
// VALIDATION DES IDENTIFIANTS
// ==================================================

function validateId(id) {
  if (
    !Number.isSafeInteger(id) ||
    id < 1
  ) {
    throw new ValidationError(
      "Identifiant invalide."
    );
  }
}

// ==================================================
// VALIDATION DES CONTACTS
// ==================================================

function validateContact(input, partial = false) {
  if (
    !input ||
    typeof input !== "object" ||
    Array.isArray(input)
  ) {
    throw new ValidationError(
      "Contact invalide."
    );
  }

  const keys = Object.keys(input);

  for (const key of keys) {
    if (!Object.hasOwn(LIMITS, key)) {
      throw new ValidationError(
        "Champ non autorisé."
      );
    }
  }

  if (partial && keys.length === 0) {
    throw new ValidationError(
      "Aucune modification fournie."
    );
  }

  const result = {};

  for (const field of Object.keys(LIMITS)) {
    if (!Object.hasOwn(input, field)) {
      if (partial) continue;

      if (field === "name") {
        throw new ValidationError(
          "Le nom est obligatoire."
        );
      }

      result[field] = "";

      continue;
    }

    const raw = input[field];

    if (
      typeof raw !== "string" ||
      /[\u0000-\u001f\u007f]/u.test(raw)
    ) {
      throw new ValidationError(
        "Champ invalide : " + field
      );
    }

    const value = raw.trim();

    if (value.length > LIMITS[field]) {
      throw new ValidationError(
        "Champ trop long : " + field
      );
    }

    if (field === "name" && value === "") {
      throw new ValidationError(
        "Le nom est obligatoire."
      );
    }

    if (
      field === "email" &&
      value &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(value)
    ) {
      throw new ValidationError(
        "Adresse e-mail invalide."
      );
    }

    result[field] = value;
  }

  return result;
}

// ==================================================
// REPOSITORY DES CONTACTS
// ==================================================

function createContactRepository(db) {
  const columns = "id, name, company, email, phone";

  // Requêtes préparées

  const list = db.prepare(`
    SELECT ${columns}
    FROM contacts
    ORDER BY id
  `);

  const get = db.prepare(`
    SELECT ${columns}
    FROM contacts
    WHERE id = ?
  `);

  const insert = db.prepare(`
    INSERT INTO contacts (
      name,
      company,
      email,
      phone
    )
    VALUES (?, ?, ?, ?)
    RETURNING ${columns}
  `);

  const update = db.prepare(`
    UPDATE contacts SET
      name = COALESCE(?, name),
      company = COALESCE(?, company),
      email = COALESCE(?, email),
      phone = COALESCE(?, phone)
    WHERE id = ?
    RETURNING ${columns}
  `);

  const remove = db.prepare(
    "DELETE FROM contacts WHERE id = ?"
  );

  return {

    // LECTURE DE TOUS LES CONTACTS

    listContacts() {
      return list.all().map(
        row => ({ ...row })
      );
    },

    // LECTURE D'UN CONTACT

    getContact(id) {
      validateId(id);

      const row = get.get(id);

      return row ? { ...row } : null;
    },

    // CREATION

    createContact(input) {
      const {
        name,
        company,
        email,
        phone
      } = validateContact(input);

      const row = insert.get(
        name,
        company,
        email,
        phone
      );

      return { ...row };
    },

    // MODIFICATION

    updateContact(id, input) {
      validateId(id);

      const values = validateContact(
        input,
        true
      );

      const row = update.get(
        values.name ?? null,
        values.company ?? null,
        values.email ?? null,
        values.phone ?? null,
        id
      );

      return row ? { ...row } : null;
    },

    // SUPPRESSION

    deleteContact(id) {
      validateId(id);

      return remove.run(id).changes === 1;
    },
  };
}

// ==================================================
// EXPORTS
// ==================================================

module.exports = {
  createContactRepository,
  ValidationError
};