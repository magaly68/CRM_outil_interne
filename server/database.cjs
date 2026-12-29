const path = require("node:path");
const { mkdirSync } = require("node:fs");
const { DatabaseSync } = require("node:sqlite");

// ==================================================
// CONFIGURATION
// ==================================================

const DB_FILE = path.resolve(
  __dirname,
  "..",
  "data",
  "claircrm.sqlite"
);

const SCHEMA_VERSION = 1;

// ==================================================
// MIGRATION DU SCHEMA
// ==================================================

function migrate(db) {
  db.exec("BEGIN IMMEDIATE");

  try {
    const { user_version: version } = db
      .prepare("PRAGMA user_version")
      .get();

    if (version > SCHEMA_VERSION) {
      throw new Error(
        "Version de base de données non prise en charge."
      );
    }

    if (version === 0) {
      db.exec(`
        CREATE TABLE contacts (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL CHECK (length(trim(name)) > 0),
          company TEXT NOT NULL DEFAULT '',
          email TEXT NOT NULL DEFAULT '',
          phone TEXT NOT NULL DEFAULT ''
        ) STRICT;

        PRAGMA user_version = 1;
      `);
    }

    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

// ==================================================
// OUVERTURE DE LA BASE
// ==================================================

function openDatabase(filename = DB_FILE) {
  if (filename !== ":memory:") {
    mkdirSync(path.dirname(filename), {
      recursive: true
    });
  }

  const db = new DatabaseSync(filename);

  try {
    db.exec(`
      PRAGMA foreign_keys = ON;
      PRAGMA busy_timeout = 5000;
    `);

    migrate(db);

    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

// ==================================================
// INITIALISATION MANUELLE
// ==================================================

if (require.main === module) {
  try {
    const db = openDatabase();

    try {
      const version = db
        .prepare("PRAGMA user_version")
        .get().user_version;

      console.log("Base ClairCRM initialisée.");
      console.log("Fichier :", DB_FILE);
      console.log("Version du schéma :", version);
    } finally {
      db.close();
    }
  } catch (error) {
    console.error(
      "Initialisation impossible :",
      error.message
    );

    process.exitCode = 1;
  }
}

// ==================================================
// EXPORTS
// ==================================================

module.exports = {
  openDatabase,
  migrate,
  DB_FILE,
  SCHEMA_VERSION
};