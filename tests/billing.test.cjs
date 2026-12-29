const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { File, Blob } = require("node:buffer");

const source = fs.readFileSync(
  path.join(__dirname, "..", "billing.js"), "utf8"
);

const KEY = "claircrm-billing-v1";
const COUNTERS = "claircrm-billing-counters-v1";

// ==================================================
// DOM SIMULÉ
// ==================================================

class Element {
  constructor(tag, env) {
    this.tag = tag;
    this.env = env;
    this.children = [];
    this.parentNode = null;
    this.dataset = {};
    this.className = "";
    this.id = "";
    this.listeners = {};
    this._text = "";
    this.attributes = {};
    this.disabled = false;
    this.open = false;
    this.files = [];
  }

  get textContent() {
    return this._text +
      this.children.map(node => node.textContent).join("");
  }

  set textContent(value) {
    this.replaceChildren();
    this._text = String(value ?? "");
  }

  set innerHTML(value) {
    throw new Error("innerHTML interdit");
  }

  set outerHTML(value) {
    throw new Error("outerHTML interdit");
  }

  insertAdjacentHTML() {
    throw new Error("Injection HTML interdite");
  }

  get value() {
    if (this._value !== undefined) return this._value;

    if (this.tag === "select") {
      return (this.children.find(node => node.selected)
        ?? this.children[0])?.value ?? "";
    }

    return "";
  }

  set value(value) {
    this._value = String(value);
  }

  append(...nodes) {
    for (const node of nodes) {
      this.insertBefore(node, null);
    }
  }

  insertBefore(node, reference) {
    if (node.tag === "#fragment") {
      for (const child of [...node.children]) {
        this.insertBefore(child, reference);
      }
      return node;
    }

    node.remove();

    const index = this.children.indexOf(reference);

    this.children.splice(
      index < 0 ? this.children.length : index,
      0,
      node
    );

    node.parentNode = this;

    return node;
  }

  replaceChildren(...nodes) {
    for (const child of [...this.children]) {
      child.remove();
    }

    this._text = "";
    this.append(...nodes);
  }

  remove() {
    if (!this.parentNode) return;

    const parent = this.parentNode;

    parent.children = parent.children.filter(
      n => n !== this
    );

    this.parentNode = null;
  }

  setAttribute(name, value) {
    this.attributes[name] = String(value);
  }

  get classList() {
    return {
      toggle: (name, force) => {
        const classes = new Set(
          this.className.split(/\s+/).filter(Boolean)
        );

        if (force) classes.add(name);
        else classes.delete(name);

        this.className = [...classes].join(" ");
      }
    };
  }

  matches(selector) {
    if (selector.startsWith("#")) {
      return this.id === selector.slice(1);
    }

    if (selector.startsWith(".")) {
      return this.className
        .split(/\s+/)
        .includes(selector.slice(1));
    }

    const match = selector.match(
      /^\[([\w-]+)(?:="([^"]*)")?\]$/
    );

    if (match) {
      const [, name, expected] = match;

      const actual = name.startsWith("data-")
        ? this.dataset[name.slice(5).replace(
            /-([a-z])/g,
            (_, c) => c.toUpperCase()
          )]
        : this[name];

      return actual !== undefined &&
        (expected === undefined || actual === expected);
    }

    return this.tag === selector;
  }

  closest(selector) {
    for (
      let node = this;
      node;
      node = node.parentNode
    ) {
      if (node.matches(selector)) return node;
    }

    return null;
  }

  querySelectorAll(selector) {
    const found = [];

    for (const child of this.children) {
      if (child.matches(selector)) {
        found.push(child);
      }

      found.push(
        ...child.querySelectorAll(selector)
      );
    }

    return found;
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] ?? null;
  }

  addEventListener(type, handler) {
    (this.listeners[type] ??= []).push(handler);
  }

  async emit(type, target = this) {
    for (const handler of this.listeners[type] ?? []) {
      await handler({
        target,
        preventDefault() {}
      });
    }
  }

  showModal() {
    this.open = true;
  }

  close() {
    this.open = false;
    void this.emit("close");
  }

  reportValidity() {
    // Les validations JS sont testées directement.
    return true;
  }

  click() {
    if (
      this.tag === "input" &&
      this.type === "file"
    ) {
      this.env.picker = this;
    }

    if (this.tag === "a") {
      this.env.downloads.push({
        href: this.href,
        name: this.download
      });
    }
  }
}

// ==================================================
// DONNÉES FICTIVES
// ==================================================

function quote(overrides = {}) {
  return {
    id: 1,
    number: "DEV-2026-001",
    type: "Devis",
    client: "Client fictif",
    title: "Objet fictif",
    amount: 125.50,
    status: "Accepté",
    ...overrides
  };
}

function invoice(overrides = {}) {
  return {
    id: 2,
    number: "FAC-2026-001",
    type: "Facture",
    client: "Client fictif",
    title: "Facture fictive",
    amount: 125.50,
    status: "En attente",
    ...overrides
  };
}

// ==================================================
// ENVIRONNEMENT DE TEST
// ==================================================

function setup(initial = [], counters = {}) {
  const env = {
    picker: null,
    downloads: [],
    blobs: [],
    alerts: [],
    failKey: null
  };

  const make = tag => new Element(tag, env);

  const body = make("body");
  const main = make("main");
  const tasks = make("section");

  tasks.id = "tasks";

  body.append(main);
  main.append(tasks);

  const document = {
    body,

    createElement: make,

    createDocumentFragment: () => make("#fragment"),

    querySelector: selector =>
      body.querySelector(selector),

    getElementById: id =>
      body.querySelector("#" + id)
  };

  const storage = new Map([
    [KEY, JSON.stringify(initial)],
    [COUNTERS, JSON.stringify(counters)]
  ]);

  class FixedDate extends Date {
    constructor(...args) {
      super(
        ...(args.length
          ? args
          : ["2026-12-15T12:00:00Z"])
      );
    }

    static now() {
      return Date.parse("2026-12-15T12:00:00Z");
    }
  }

  class FileReader {
    async readAsDataURL(blob) {
      try {
        const base64 = Buffer.from(
          await blob.arrayBuffer()
        ).toString("base64");

        this.result =
          "data:" + blob.type + ";base64," + base64;

        this.onload();
      } catch {
        this.onerror();
      }
    }
  }

  const context = {
    document,
    Element,
    File,
    Blob,
    FileReader,
    atob,

    Date: FixedDate,

    localStorage: {
      getItem: key => storage.get(key) ?? null,

      setItem(key, value) {
        if (env.failKey === key) {
          throw new Error("Quota simulé");
        }

        storage.set(key, String(value));
      }
    },

    alert: message => env.alerts.push(message),

    confirm: () => true,

    console: {
      error() {}
    },

    URL: {
      createObjectURL(blob) {
        env.blobs.push(blob);
        return "blob:fictif";
      },

      revokeObjectURL() {}
    },

    setTimeout() {}
  };

  vm.runInNewContext(source, context, {
    filename: "billing.js"
  });

  const billing = document.getElementById("billing");

  return {
    env,
    document,
    billing,
    storage,

    data: () => JSON.parse(storage.get(KEY)),

    async click(selector) {
      const target = billing.querySelector(selector);

      assert.ok(
        target,
        "Élément absent : " + selector
      );

      await billing.emit("click", target);

      return target;
    },

    form() {
      const form = body.querySelector("form");

      assert.ok(form, "Formulaire absent");

      return form;
    },

    async submit(values) {
      const form = this.form();

      for (const [name, value] of Object.entries(values)) {
        const field = form.querySelector(
          '[name="' + name + '"]'
        );

        assert.ok(
          field,
          "Champ absent : " + name
        );

        field.value = value;
      }

      await form.emit("submit");
    }
  };
}

const values = {
  client: "Client fictif",
  title: "Prestation fictive",
  amount: "250.75"
};

// ==================================================
// TEST 1 : INITIALISATION
// ==================================================

test("La vue de facturation est créée", () => {
  const app = setup();

  assert.ok(app.billing);

  assert.ok(
    app.billing.querySelector(
      '[data-new-document="Devis"]'
    )
  );

  assert.ok(
    app.billing.querySelector(
      '[data-new-document="Facture"]'
    )
  );

  assert.deepEqual(app.data(), []);
});

// ==================================================
// TEST 2 : PROTECTION XSS DU CLIENT
// ==================================================

test("Le nom du client reste du texte", () => {
  const app = setup([
    quote({
      client: "<b>Client fictif</b>"
    })
  ]);

  assert.ok(
    app.billing.textContent.includes(
      "<b>Client fictif</b>"
    )
  );

  assert.equal(
    app.billing.querySelector("b"),
    null
  );
});

// ==================================================
// TEST 3 : PROTECTION XSS DU TITRE
// ==================================================

test("Le titre du document reste du texte", () => {
  const app = setup([
    quote({
      title: "<i>Objet fictif</i>"
    })
  ]);

  assert.ok(
    app.billing.textContent.includes(
      "<i>Objet fictif</i>"
    )
  );

  assert.equal(
    app.billing.querySelector("i"),
    null
  );
});

// ==================================================
// TEST 4 : CRÉATION D'UN DEVIS
// ==================================================

test("Un devis est créé avec un numéro unique", async () => {
  const app = setup(
    [quote()],
    { "DEV-2026-": 5 }
  );

  await app.click('[data-new-document="Devis"]');
  await app.submit(values);

  const docs = app.data();

  assert.equal(docs.length, 2);
  assert.equal(docs[1].number, "DEV-2026-006");
  assert.equal(docs[1].type, "Devis");
  assert.equal(docs[1].amount, 250.75);
  assert.equal(docs[1].status, "À envoyer");
});

// ==================================================
// TEST 5 : CRÉATION D'UNE FACTURE
// ==================================================

test("Une facture est créée avec le bon statut", async () => {
  const app = setup();

  await app.click('[data-new-document="Facture"]');
  await app.submit(values);

  const [doc] = app.data();

  assert.equal(doc.number, "FAC-2026-001");
  assert.equal(doc.type, "Facture");
  assert.equal(doc.status, "En attente");
});

// ==================================================
// TEST 6 : VALIDATION DES MONTANTS
// ==================================================

test("Les montants invalides sont refusés", async () => {
  for (const amount of [
    "-10",
    "10.123",
    "",
    "Infinity"
  ]) {
    const app = setup();

    await app.click('[data-new-document="Devis"]');

    await app.submit({
      ...values,
      amount
    });

    assert.deepEqual(app.data(), []);

    assert.ok(
      app.env.alerts.length > 0
    );
  }
});

// ==================================================
// TEST 7 : MODIFICATION D'UN DOCUMENT
// ==================================================

test("La modification conserve le numéro et le type", async () => {
  const app = setup([quote()]);

  await app.click('[data-edit-document="1"]');

  assert.equal(
    app.form().querySelector('[name="type"]').disabled,
    true
  );

  await app.submit({
    title: "Objet modifié",
    amount: "300"
  });

  const [doc] = app.data();

  assert.equal(doc.title, "Objet modifié");
  assert.equal(doc.amount, 300);
  assert.equal(doc.number, "DEV-2026-001");
  assert.equal(doc.type, "Devis");
});

// ==================================================
// TEST 8 : CONVERSION DEVIS / FACTURE
// ==================================================

test("Un devis est converti en facture sans copier sa pièce jointe", async () => {
  const attachment = {
    name: "test.csv",
    type: "text/csv",
    data: "data:text/csv;base64,YQ=="
  };

  const app = setup([
    quote({ attachment })
  ]);

  await app.click('[data-convert="1"]');

  const docs = app.data();

  assert.equal(docs.length, 2);
  assert.equal(docs[0].status, "Facturé");

  assert.deepEqual(
    docs[0].attachment,
    attachment
  );

  assert.equal(docs[1].type, "Facture");
  assert.equal(docs[1].status, "En attente");
  assert.equal(docs[1].sourceQuoteId, 1);
  assert.equal(docs[1].attachment, undefined);
});

// ==================================================
// TEST 9 : PRÉVENTION DES DOUBLONS
// ==================================================

test("Une seconde conversion est refusée", async () => {
  const app = setup([quote()]);

  const oldButton = await app.click(
    '[data-convert="1"]'
  );

  assert.equal(
    app.billing.querySelector('[data-convert="1"]'),
    null
  );

  await app.billing.emit("click", oldButton);

  assert.equal(app.data().length, 2);

  assert.ok(
    app.env.alerts.length > 0
  );
});

// ==================================================
// TEST 10 : RÈGLEMENT D'UNE FACTURE
// ==================================================

test("Une facture peut être marquée réglée", async () => {
  const app = setup([invoice()]);

  await app.click('[data-paid="2"]');

  assert.equal(
    app.data()[0].status,
    "Réglée"
  );

  assert.equal(
    app.billing.querySelector('[data-paid="2"]'),
    null
  );
});

// ==================================================
// TEST 11 : PIÈCES JOINTES
// ==================================================

test("Les pièces jointes autorisées et interdites sont distinguées", async () => {
  const app = setup([
    quote({
      attachment: {
        name: "test.csv",
        type: "text/csv",
        data: "data:text/csv;base64,YQ=="
      }
    }),

    invoice({
      attachment: {
        name: "fichier.svg",
        type: "image/svg+xml",
        data: "data:image/svg+xml;base64,YQ=="
      }
    })
  ]);

  // Téléchargement autorisé

  await app.click('[data-download-document="1"]');

  assert.equal(
    app.env.downloads.length,
    1
  );

  assert.equal(
    app.env.blobs[0].type,
    "text/csv"
  );

  // Téléchargement interdit

  await app.click('[data-download-document="2"]');

  assert.equal(
    app.env.downloads.length,
    1
  );

  assert.ok(
    app.env.alerts.length > 0
  );

  // Refus d'un fichier HTML

  await app.click("[data-import-file]");

  app.env.picker.files = [
    new File(
      ["fictif"],
      "test.html",
      { type: "text/html" }
    )
  ];

  await app.env.picker.emit("change");

  assert.equal(
    app.document.querySelector("dialog"),
    null
  );

  assert.equal(
    app.env.alerts.length,
    2
  );

  // Import autorisé d'un CSV

  app.env.picker.files = [
    new File(
      ["a;b"],
      "test.csv",
      { type: "text/csv" }
    )
  ];

  await app.env.picker.emit("change");
  await app.submit(values);

  assert.equal(
    app.data()[2].attachment.type,
    "text/csv"
  );

  assert.equal(
    app.data()[2].attachment.data,
    "data:text/csv;base64,YTti"
  );
});

// ==================================================
// TEST 12 : ÉCHEC DE SAUVEGARDE
// ==================================================

test("Un échec de sauvegarde conserve les données précédentes", async () => {
  const app = setup([invoice()]);

  const before = app.storage.get(KEY);

  // Simulation d'un stockage saturé

  app.env.failKey = KEY;

  await app.click('[data-paid="2"]');

  assert.equal(
    app.storage.get(KEY),
    before
  );

  assert.ok(
    app.billing.querySelector('[data-paid="2"]')
  );

  assert.ok(
    app.env.alerts.length > 0
  );

  // Nouvel essai après résolution du problème

  app.env.failKey = null;

  await app.click('[data-paid="2"]');

  assert.equal(
    app.data()[0].status,
    "Réglée"
  );
});