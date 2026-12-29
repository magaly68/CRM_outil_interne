const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(
  path.join(__dirname, "..", "enhancements.js"),
  "utf8",
);

// DOM simulé

class Element {
  constructor(tagName = "div") {
    this.tagName = tagName.toUpperCase();
    this.className = "";
    this.id = "";
    this.dataset = {};
    this.style = {};
    this.attributes = {};
    this.childNodes = [];
    this.parentNode = null;
    this.value = "";
    this.listeners = {};
    this._text = "";
  }

  get children() {
    return this.childNodes.filter(
      (node) => node.tagName !== "#TEXT",
    );
  }

  get parentElement() {
    return this.parentNode;
  }

  get textContent() {
    return (
      this._text +
      this.childNodes
        .map((node) => node.textContent)
        .join("")
    );
  }

  set textContent(value) {
    this.replaceChildren();
    this._text = String(value ?? "");
  }

  set innerHTML(value) {
    throw new Error("Utilisation de innerHTML interdite");
  }

  set outerHTML(value) {
    throw new Error("Utilisation de outerHTML interdite");
  }

  insertAdjacentHTML() {
    throw new Error("Injection HTML interdite");
  }

  get classList() {
    const element = this;

    return {
      contains(name) {
        return element.className.split(/\s+/).includes(name);
      },

      add(...names) {
        const classes = new Set(
          element.className.split(/\s+/).filter(Boolean),
        );

        names.forEach((name) => classes.add(name));
        element.className = [...classes].join(" ");
      },

      remove(...names) {
        element.className = element.className
          .split(/\s+/)
          .filter((name) => !names.includes(name))
          .join(" ");
      },

      toggle(name, force) {
        const active =
          force === undefined
            ? !this.contains(name)
            : Boolean(force);

        if (active) this.add(name);
        else this.remove(name);

        return active;
      },
    };
  }

  normalize(node) {
    if (node instanceof Element) return node;

    const text = new Element("#text");
    text.textContent = node;

    return text;
  }

  append(...nodes) {
    for (const value of nodes) {
      const node = this.normalize(value);
      node.remove();
      node.parentNode = this;
      this.childNodes.push(node);
    }
  }

  appendChild(node) {
    this.append(node);
    return node;
  }

  prepend(...nodes) {
    for (const value of [...nodes].reverse()) {
      const node = this.normalize(value);
      node.remove();
      node.parentNode = this;
      this.childNodes.unshift(node);
    }
  }

  insertBefore(value, reference) {
    const node = this.normalize(value);

    node.remove();
    node.parentNode = this;

    const index = this.childNodes.indexOf(reference);

    if (index === -1) {
      this.childNodes.push(node);
    } else {
      this.childNodes.splice(index, 0, node);
    }

    return node;
  }

  after(...nodes) {
    if (!this.parentNode) return;

    const parent = this.parentNode;
    const index = parent.childNodes.indexOf(this);
    const reference = parent.childNodes[index + 1];

    nodes.forEach((node) => {
      parent.insertBefore(node, reference);
    });
  }

  replaceChildren(...nodes) {
    this.childNodes.forEach((node) => {
      node.parentNode = null;
    });

    this.childNodes = [];
    this._text = "";
    this.append(...nodes);
  }

  remove() {
    if (!this.parentNode) return;

    const parent = this.parentNode;

    parent.childNodes = parent.childNodes.filter(
      (node) => node !== this,
    );

    this.parentNode = null;
  }

  setAttribute(name, value) {
    this.attributes[name] = String(value);

    if (name === "id") this.id = String(value);
    if (name === "class") this.className = String(value);

    if (name.startsWith("data-")) {
      const key = name
        .slice(5)
        .replace(/-([a-z])/g, (_, letter) =>
          letter.toUpperCase(),
        );

      this.dataset[key] = String(value);
    }
  }

  getAttribute(name) {
    return this.attributes[name] ?? null;
  }

  addEventListener(type, handler) {
    this.listeners[type] ??= [];
    this.listeners[type].push(handler);
  }

  emit(type, target = this) {
    const event = {
      target,
      preventDefault() {},
    };

    for (const handler of this.listeners[type] ?? []) {
      handler(event);
    }

    this[`on${type}`]?.(event);
  }

  matches(selector) {
    if (selector.startsWith(".")) {
      return this.classList.contains(selector.slice(1));
    }

    if (selector.startsWith("#")) {
      return this.id === selector.slice(1);
    }

    const dataMatch = selector.match(
      /^\[data-([\w-]+)(?:=["']?([^"'\]]+)["']?)?\]$/,
    );

    if (dataMatch) {
      const key = dataMatch[1].replace(
        /-([a-z])/g,
        (_, letter) => letter.toUpperCase(),
      );

      return (
        Object.hasOwn(this.dataset, key) &&
        (dataMatch[2] === undefined ||
          String(this.dataset[key]) === dataMatch[2])
      );
    }

    return this.tagName === selector.toUpperCase();
  }

  closest(selector) {
    let current = this;

    while (current) {
      if (current.matches(selector)) return current;
      current = current.parentNode;
    }

    return null;
  }

  querySelectorAll(selector) {
    const selectors = selector
      .split(",")
      .map((value) => value.trim());

    const result = [];

    function visit(node) {
      for (const child of node.children) {
        const matching = selectors.some((value) => {
          const parts = value.split(/\s+/);
          const last = parts.pop();

          if (!child.matches(last)) return false;

          let parent = child.parentNode;

          while (parts.length) {
            const expected = parts.pop();

            while (parent && !parent.matches(expected)) {
              parent = parent.parentNode;
            }

            if (!parent) return false;

            parent = parent.parentNode;
          }

          return true;
        });

        if (matching) result.push(child);

        visit(child);
      }
    }

    visit(this);

    return result;
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] ?? null;
  }

  click() {
    this.emit("click");
  }

  focus() {}
}

// Document simulé

function createDocument() {
  const html = new Element("html");
  const head = new Element("head");
  const body = new Element("body");

  html.append(head, body);

  return {
    documentElement: html,
    head,
    body,
    listeners: {},

    createElement(tag) {
      return new Element(tag);
    },

    createTextNode(value) {
      const node = new Element("#text");
      node.textContent = value;
      return node;
    },

    getElementById(id) {
      return html.querySelector(`#${id}`);
    },

    querySelector(selector) {
      return html.querySelector(selector);
    },

    querySelectorAll(selector) {
      return html.querySelectorAll(selector);
    },

    addEventListener(type, handler) {
      this.listeners[type] ??= [];
      this.listeners[type].push(handler);
    },

    emit(type, target) {
      for (const handler of this.listeners[type] ?? []) {
        handler({
          target,
          preventDefault() {},
        });
      }
    },
  };
}

// Données exclusivement fictives

function setup() {
  const document = createDocument();

  const sidebar = new Element("aside");
  sidebar.className = "sidebar";

  const nav = new Element("nav");
  sidebar.append(nav);

  const main = new Element("main");

  const topbar = new Element("header");
  topbar.className = "topbar";

  const tasks = new Element("section");
  tasks.id = "tasks";

  const billing = new Element("section");
  billing.id = "billing";

  const billingHead = new Element("div");
  billingHead.className = "section-head";

  billing.append(billingHead);
  main.append(topbar, billing, tasks);

  document.body.append(sidebar, main);

  const db = {
    contacts: [
      {
        id: 1,
        name: "<b>Client fictif</b>",
        company: 'Entreprise "Démo"',
        email: "client@example.invalid",
        phone: "0000000000",
        status: "Prospect",
      },
      {
        id: 2,
        name: "=1+1",
        company: "Société fictive B",
        email: "test@example.invalid",
        phone: "0000000000",
        status: "Client",
      },
    ],

    opportunities: [
      {
        id: 1,
        title: "<b>Opportunité fictive</b>",
        company: 'Entreprise "Démo"',
        amount: 1000,
        stage: "Prospection",
        probability: 25,
      },
      {
        id: 2,
        title: "Opportunité terminée",
        company: "Société fictive B",
        amount: 500,
        stage: "Gagnée",
        probability: 100,
      },
    ],

    tasks: [
      {
        id: 1,
        title: "Tâche fictive en retard",
        date: "2026-12-14",
        done: false,
      },
    ],

    projects: [
      {
        id: 1,
        name: "Projet fictif",
        title: "Projet fictif",
        company: "Entreprise fictive",
        status: "En cours",
        progress: 50,
        description: "Description de test",
      },
    ],
  };

  const storage = new Map([
    [
      "claircrm-activities-v1",
      JSON.stringify([
        {
          id: 1,
          contact: 1,
          type: "Note",
          text: "<b>Note fictive</b>",
          date: "2026-12-15",
        },
      ]),
    ],
  ]);

  const writes = [];
  const exports = [];
  const alerts = [];
  const prompts = [];
  const printedDocuments = [];

  let saveCount = 0;
  let renderCount = 0;

  class FixedDate extends Date {
    constructor(...args) {
      super(
        ...(args.length
          ? args
          : ["2026-12-15T12:00:00Z"]),
      );
    }

    static now() {
      return new Date(
        "2026-12-15T12:00:00Z",
      ).getTime();
    }
  }

  const context = {
    document,
    db,
    Date: FixedDate,
    Element,
    Blob,
    console,

    stages: [
      "Prospection",
      "Qualification",
      "Proposition",
      "Négociation",
      "Gagnée",
    ],

    localStorage: {
      getItem(key) {
        return storage.get(key) ?? null;
      },

      setItem(key, value) {
        storage.set(key, String(value));
        writes.push(key);
      },
    },

    save() {
      saveCount++;
    },

    render() {
      renderCount++;
    },

    prompt() {
      return prompts.shift() ?? null;
    },

    alert(message) {
      alerts.push(message);
    },

    confirm() {
      return true;
    },

    URL: {
      createObjectURL(blob) {
        exports.push(blob);
        return "blob:export-fictif";
      },

      revokeObjectURL() {},
    },

    setTimeout() {},

    MutationObserver: class {
      constructor(callback) {
        this.callback = callback;
      }

      observe() {}
      disconnect() {}
    },

    open() {
      const printDocument = createDocument();

      return {
        document: printDocument,
        opener: null,
        focus() {},

        print() {
          printedDocuments.push(printDocument);
        },
      };
    },
  };

  context.window = context;

  vm.createContext(context);

  vm.runInContext(source, context, {
    filename: "enhancements.js",
  });

  return {
    document,
    db,
    context,
    storage,
    writes,
    exports,
    alerts,
    prompts,
    printedDocuments,

    click(target) {
      document.emit("click", target);
    },

    get saveCount() {
      return saveCount;
    },

    get renderCount() {
      return renderCount;
    },
  };
}

// Tests automatisés

test("Les vues supplémentaires sont créées", () => {
  const { document } = setup();

  for (const id of ["clients", "kanban", "insights"]) {
    assert.ok(document.getElementById(id));

    assert.ok(
      document.querySelector(`[data-view="${id}"]`),
    );
  }
});

test("Les noms des clients restent du texte", () => {
  const { document } = setup();

  const clients = document.getElementById("clients");

  assert.ok(
    clients.textContent.includes("<b>Client fictif</b>"),
  );

  assert.equal(clients.querySelector("b"), null);
});

test("Les notes commerciales restent du texte", () => {
  const { document } = setup();

  const clients = document.getElementById("clients");

  assert.ok(
    clients.textContent.includes("<b>Note fictive</b>"),
  );
});

test("Une nouvelle note est enregistrée", () => {
  const app = setup();

  app.prompts.push("Nouvelle note fictive");

  const button = app.document.querySelector(
    ".add-activity",
  );

  assert.ok(button);

  app.click(button);

  const activities = JSON.parse(
    app.storage.get("claircrm-activities-v1"),
  );

  assert.ok(
    activities.some(
      (activity) =>
        activity.text === "Nouvelle note fictive",
    ),
  );

  assert.ok(
    app.writes.includes("claircrm-activities-v1"),
  );
});

test("Une note annulée ne modifie pas le stockage", () => {
  const app = setup();

  app.prompts.push(null);

  const before = app.storage.get(
    "claircrm-activities-v1",
  );

  app.click(
    app.document.querySelector(".add-activity"),
  );

  assert.equal(
    app.storage.get("claircrm-activities-v1"),
    before,
  );
});

test("Les opportunités du Kanban restent du texte", () => {
  const { document } = setup();

  const kanban = document.getElementById("kanban");

  assert.ok(
    kanban.textContent.includes(
      "<b>Opportunité fictive</b>",
    ),
  );
});

test("Une opportunité peut changer d'étape", () => {
  const app = setup();

  const button = app.document
    .querySelectorAll(".move-deal")
    .find((element) => element.dataset.id === "1");

  assert.ok(button);

  app.click(button);

  assert.equal(
    app.db.opportunities[0].stage,
    "Qualification",
  );

  assert.equal(app.saveCount, 1);
  assert.ok(app.renderCount >= 1);
});

test("Une opportunité gagnée ne peut plus avancer", () => {
  const { document } = setup();

  const button = document
    .querySelectorAll(".move-deal")
    .find((element) => element.dataset.id === "2");

  assert.equal(button, undefined);
});

test("La recherche globale filtre les fiches clients", () => {
  const { document } = setup();

  const search = document.getElementById(
    "globalSearch",
  );

  assert.ok(search);

  search.value = "Société fictive B";
  search.emit("input");

  const cards = document.querySelectorAll(
    ".client-card",
  );

  const visible = cards.filter(
    (card) => !card.classList.contains("search-hidden"),
  );

  assert.equal(visible.length, 1);

  assert.ok(
    visible[0].textContent.includes("Société fictive B"),
  );

  search.value = "";
  search.emit("input");

  assert.ok(
    cards.every(
      (card) =>
        !card.classList.contains("search-hidden"),
    ),
  );
});

test("Les tâches en retard déclenchent un rappel", () => {
  const app = setup();

  assert.ok(
    app.document.getElementById("reminderBar"),
  );

  app.db.tasks[0].done = true;

  app.context.render();

  assert.equal(
    app.document.getElementById("reminderBar"),
    null,
  );
});

test("L'export CSV neutralise les formules et échappe les guillemets", async () => {
  const app = setup();

  const button = app.document.getElementById(
    "exportData",
  );

  assert.ok(button);

  app.click(button);

  assert.equal(app.exports.length, 1);

  const csv = await app.exports[0].text();

  assert.ok(csv.includes("\"'=1+1\""));

  assert.ok(
    csv.includes('"Entreprise ""Démo"""'),
  );
});

test("Le document imprimable est généré sans injection HTML", () => {
  const app = setup();

  const button = app.document.getElementById(
    "createPdf",
  );

  assert.ok(button);

  app.click(button);

  assert.equal(app.printedDocuments.length, 1);

  assert.ok(
    app.printedDocuments[0].querySelector("table"),
  );
});