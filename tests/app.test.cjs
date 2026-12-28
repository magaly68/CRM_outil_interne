const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");

const source = fs.readFileSync(
  path.join(root, "app.js"),
  "utf8"
);

// ==================================================
// DONNEES FICTIVES
// ==================================================

function fixtures() {
  return {
    contacts: [
      {
        id: 1,
        name: "Contact test",
        company: "<b>Entreprise fictive</b>",
        email: "contact@example.com",
        phone: "0100000000",
      },
    ],

    opportunities: [
      {
        id: 2,
        title: "<b>Opportunité fictive</b>",
        company: "Entreprise fictive",
        amount: 150.50,
        stage: "Prospection",
      },
    ],

    tasks: [
      {
        id: 3,
        title: "<b>Tâche fictive</b>",
        date: "2026-12-27",
        time: "09:00",
        type: "Relance",
        done: false,
      },
    ],

    projects: [
      {
        id: 4,
        name: "Projet fictif",
        description: "<p>Description fictive</p>",
        status: "En cours",
      },
    ],
  };
}

// ==================================================
// SIMULATION MINIMALE DU DOM
// ==================================================

function createElement(tag = "div") {
  return {
    tagName: tag.toUpperCase(),
    className: "",
    textContent: "",
    value: "",
    dataset: {},
    children: [],
    open: false,

    append(...nodes) {
      this.children.push(...nodes);
    },

    replaceChildren(...nodes) {
      this.children = nodes;
    },

    setAttribute() {},

    addEventListener() {},

    showModal() {
      this.open = true;
    },

    close() {
      this.open = false;
    },

    set innerHTML(value) {
      throw new Error(
        "Utilisation interdite de innerHTML"
      );
    },

    set outerHTML(value) {
      throw new Error(
        "Utilisation interdite de outerHTML"
      );
    },
  };
}

function collectText(node) {
  if (typeof node === "string") {
    return node;
  }

  return [
    node.textContent ?? "",
    ...(node.children ?? []).map(collectText),
  ].join(" ");
}

// ==================================================
// ENVIRONNEMENT DE TEST ISOLE
// ==================================================

function createEnvironment(options = {}) {
  const {
    stored = JSON.stringify(fixtures()),
    failSave = false,
  } = options;

  const elements = new Map();
  const storage = new Map();
  const alerts = [];
  let writes = 0;

  if (stored !== null) {
    storage.set("claircrm-data-v2", stored);
  }

  const context = vm.createContext({
    console: {
      log() {},
      warn() {},
      error() {},
    },

    structuredClone,

    alert(message) {
      alerts.push(message);
    },

    confirm() {
      return true;
    },

    CustomEvent: class {
      constructor(type) {
        this.type = type;
      }
    },

    localStorage: {
      getItem(key) {
        return storage.get(key) ?? null;
      },

      setItem(key, value) {
        if (failSave) {
          throw new Error("Stockage indisponible");
        }

        writes++;
        storage.set(key, value);
      },
    },

    document: {
      getElementById(id) {
        if (!elements.has(id)) {
          elements.set(id, createElement());
        }

        return elements.get(id);
      },

      createElement,

      createDocumentFragment() {
        return createElement("fragment");
      },

      createTextNode(value) {
        return String(value);
      },

      addEventListener() {},
      dispatchEvent() {},
    },
  });

  vm.runInContext(source, context);

  return {
    context,
    elements,
    storage,
    alerts,

    get writes() {
      return writes;
    },

    run(code) {
      return vm.runInContext(code, context);
    },
  };
}

// ==================================================
// TEST 1 - SYNTAXE DES MODULES
// ==================================================

test("Les quatre modules JavaScript sont valides", () => {
  for (const file of [
    "app.js",
    "calendar.js",
    "enhancements.js",
    "billing.js",
  ]) {
    const code = fs.readFileSync(
      path.join(root, file),
      "utf8"
    );

    assert.doesNotThrow(
      () => new vm.Script(code, { filename: file })
    );
  }
});

// ==================================================
// TEST 2 - INITIALISATION
// ==================================================

test("ClairCRM démarre avec des données fictives", () => {
  const env = createEnvironment();

  assert.equal(env.run("db.contacts.length"), 1);
  assert.equal(env.run("db.opportunities.length"), 1);
  assert.equal(env.run("db.tasks.length"), 1);
  assert.equal(env.run("db.projects.length"), 1);
});

// ==================================================
// TEST 3 - ABSENCE D'ECRASEMENT AU DEMARRAGE
// ==================================================

test("Le démarrage ne modifie pas le stockage", () => {
  const env = createEnvironment();

  assert.equal(env.writes, 0);
});

// ==================================================
// TEST 4 - STOCKAGE INCOMPATIBLE
// ==================================================

test("Une structure de stockage invalide est refusée", () => {
  assert.throws(
    () =>
      createEnvironment({
        stored: JSON.stringify({
          contacts: [],
          opportunities: [],
        }),
      }),
    /Stockage ClairCRM incompatible/
  );
});

// ==================================================
// TEST 5 - PROTECTION XSS DES CONTACTS
// ==================================================

test("Les contacts sont affichés sous forme de texte", () => {
  const env = createEnvironment();

  const content = collectText(
    env.elements.get("contactsTable")
  );

  assert.ok(
    content.includes("<b>Entreprise fictive</b>")
  );
});

// ==================================================
// TEST 6 - PROTECTION XSS DES OPPORTUNITES
// ==================================================

test("Les opportunités restent du texte", () => {
  const env = createEnvironment();

  const content = collectText(
    env.elements.get("pipeline")
  );

  assert.ok(
    content.includes("<b>Opportunité fictive</b>")
  );
});

// ==================================================
// TEST 7 - PROTECTION XSS DES TACHES
// ==================================================

test("Les titres des tâches restent du texte", () => {
  const env = createEnvironment();

  const content = collectText(
    env.elements.get("taskList")
  );

  assert.ok(
    content.includes("<b>Tâche fictive</b>")
  );
});

// ==================================================
// TEST 8 - PROTECTION XSS DES PROJETS
// ==================================================

test("Les descriptions des projets restent du texte", () => {
  const env = createEnvironment();

  const content = collectText(
    env.elements.get("projectDetail")
  );

  assert.ok(
    content.includes("<p>Description fictive</p>")
  );
});

// ==================================================
// TEST 9 - VALIDATION DES DATES
// ==================================================

test("Les dates impossibles sont refusées", () => {
  const env = createEnvironment();

  assert.equal(
    env.run('date("2026-02-31")'),
    "Date invalide"
  );

  assert.notEqual(
    env.run('date("2026-12-27")'),
    "Date invalide"
  );
});

// ==================================================
// TEST 10 - VALIDATION DES MONTANTS
// ==================================================

test("Les montants négatifs sont refusés", () => {
  const env = createEnvironment();

  assert.throws(
    () => env.run(`
      validateValues("opportunity", {
        title: "Test",
        amount: "-150",
        stage: "Prospection"
      })
    `),
    /Montant invalide/
  );
});

// ==================================================
// TEST 11 - SAUVEGARDE
// ==================================================

test("Les modifications sont enregistrées", () => {
  const env = createEnvironment();

  env.run(`
    db.contacts[0].name = "Contact modifié";
    save();
  `);

  const saved = JSON.parse(
    env.storage.get("claircrm-data-v2")
  );

  assert.equal(
    saved.contacts[0].name,
    "Contact modifié"
  );

  assert.equal(env.writes, 1);
});

// ==================================================
// TEST 12 - ECHEC DE SAUVEGARDE
// ==================================================

test("Un échec de sauvegarde restaure les données", () => {
  const env = createEnvironment({
    failSave: true,
  });

  env.run(`
    db.contacts[0].name = "Modification échouée";
  `);

  assert.equal(env.run("save()"), false);

  assert.equal(
    env.run("db.contacts[0].name"),
    "Contact test"
  );

  assert.equal(env.writes, 0);
  assert.equal(env.alerts.length, 1);
});
