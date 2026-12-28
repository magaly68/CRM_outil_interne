const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(
  path.join(__dirname, "..", "calendar.js"),
  "utf8"
);

// ==================================================
// DATE FIXE POUR DES TESTS REPRODUCTIBLES
// ==================================================

class FixedDate extends Date {
  constructor(...args) {
    if (args.length === 0) {
      super(2026, 11, 15, 12, 0, 0);
    } else {
      super(...args);
    }
  }
}

// ==================================================
// SIMULATION DU DOM
// ==================================================

class MockElement {
  constructor(tag = "div") {
    this.tagName = tag.toUpperCase();
    this.className = "";
    this.textContent = "";
    this.id = "";
    this.dataset = {};
    this.children = [];
    this.listeners = new Map();
    this.parentNode = null;
  }

  append(...nodes) {
    for (const node of nodes) {
      if (node instanceof MockElement) {
        node.parentNode = this;
      }

      this.children.push(node);
    }
  }

  replaceChildren(...nodes) {
    this.children = [];
    this.append(...nodes);
  }

  insertBefore(node, reference) {
    node.parentNode = this;

    const index = this.children.indexOf(reference);

    if (index === -1) {
      this.children.push(node);
    } else {
      this.children.splice(index, 0, node);
    }
  }

  setAttribute(name, value) {
    this[name] = String(value);
  }

  addEventListener(type, callback) {
    this.listeners.set(type, callback);
  }

  closest(selector) {
    if (matches(this, selector)) {
      return this;
    }

    return this.parentNode?.closest(selector) ?? null;
  }

  querySelector(selector) {
    return walk(this).find(
      (node) => matches(node, selector)
    ) ?? null;
  }

  focus() {
    this.focused = true;
  }

  set innerHTML(value) {
    throw new Error(
      "Utilisation interdite de innerHTML"
    );
  }

  set outerHTML(value) {
    throw new Error(
      "Utilisation interdite de outerHTML"
    );
  }
}

function matches(node, selector) {
  const match = selector.match(
    /^\[data-([\w-]+)(?:="([^"]*)")?\]$/
  );

  if (!match) return false;

  const key = match[1].replace(
    /-([a-z])/g,
    (_, letter) => letter.toUpperCase()
  );

  return (
    Object.hasOwn(node.dataset, key) &&
    (
      match[2] === undefined ||
      node.dataset[key] === match[2]
    )
  );
}

function walk(node) {
  if (!(node instanceof MockElement)) {
    return [];
  }

  return [
    node,
    ...node.children.flatMap(walk),
  ];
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

function hasClass(node, className) {
  return node.className
    .split(/\s+/)
    .includes(className);
}

// ==================================================
// DONNEES FICTIVES
// ==================================================

function fixtures() {
  return [
    {
      id: 1,
      title: "<b>Tâche fictive</b>",
      date: "2026-12-15",
      time: "09:00",
      type: "Relance",
      kind: "task",
      done: false,
    },
    {
      id: 2,
      title: "Rendez-vous fictif",
      date: "2026-12-15",
      time: "14:00",
      type: "Rendez-vous",
      kind: "appointment",
      done: false,
    },
  ];
}

// ==================================================
// ENVIRONNEMENT DE TEST
// ==================================================

function createEnvironment() {
  const main = new MockElement("main");
  const sidebar = new MockElement("nav");
  const tasksSection = new MockElement("section");

  tasksSection.id = "tasks";

  main.append(tasksSection);

  const events = new Map();
  const dialogCalls = [];

  const db = {
    tasks: fixtures(),
  };

  const context = vm.createContext({
    Date: FixedDate,
    Element: MockElement,
    db,

    console: {
      log() {},
      warn() {},
      error() {},
    },

    dialog(...args) {
      dialogCalls.push(args);
    },

    document: {
      createElement(tag) {
        return new MockElement(tag);
      },

      createTextNode(value) {
        return String(value);
      },

      querySelector(selector) {
        if (selector === "main") return main;

        if (selector === ".sidebar nav") {
          return sidebar;
        }

        return null;
      },

      getElementById(id) {
        if (id === "tasks") return tasksSection;

        return walk(main).find(
          (node) => node.id === id
        ) ?? null;
      },

      addEventListener(type, callback) {
        events.set(type, callback);
      },
    },
  });

  vm.runInContext(source, context);

  const section = walk(main).find(
    (node) => node.id === "calendar"
  );

  return {
    main,
    sidebar,
    section,
    db,
    dialogCalls,

    find(selector) {
      return section.querySelector(selector);
    },

    all(className) {
      return walk(section).filter(
        (node) => hasClass(node, className)
      );
    },

    click(target) {
      assert.ok(target, "Élément introuvable");

      section.listeners.get("click")({
        target,
      });
    },

    update() {
      events.get("claircrm:updated")();
    },
  };
}

// ==================================================
// TEST 1 - INITIALISATION
// ==================================================

test("Le calendrier est correctement initialisé", () => {
  const env = createEnvironment();

  assert.ok(env.section);

  assert.equal(
    env.section.id,
    "calendar"
  );

  assert.ok(
    hasClass(env.section, "view")
  );

  assert.ok(
    env.sidebar.children.some(
      (node) =>
        node.dataset.view === "calendar"
    )
  );
});

// ==================================================
// TEST 2 - GRILLE MENSUELLE
// ==================================================

test("Le calendrier contient 42 cases", () => {
  const env = createEnvironment();

  assert.equal(
    env.all("calendar-day").length,
    42
  );

  assert.equal(
    env.all("calendar-date").length,
    42
  );
});

// ==================================================
// TEST 3 - DATES ET JOURS DE LA SEMAINE
// ==================================================

test("La grille respecte les semaines et les dates locales", () => {
  const env = createEnvironment();

  const dates = env.all("calendar-date");

  assert.equal(
    dates[0].dataset.calDate,
    "2026-11-30"
  );

  assert.equal(
    dates.at(-1).dataset.calDate,
    "2027-01-10"
  );

  const weekdays =
    env.all("calendar-weekdays")[0];

  assert.deepEqual(
    weekdays.children.map(
      (node) => node.textContent
    ),
    ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"]
  );
});

// ==================================================
// TEST 4 - MOIS PRECEDENT
// ==================================================

test("La navigation vers le mois précédent fonctionne", () => {
  const env = createEnvironment();

  env.click(
    env.find('[data-cal-nav="-1"]')
  );

  assert.ok(
    collectText(env.section)
      .includes("novembre 2026")
  );
});

// ==================================================
// TEST 5 - MOIS SUIVANT
// ==================================================

test("La navigation vers le mois suivant fonctionne", () => {
  const env = createEnvironment();

  env.click(
    env.find('[data-cal-nav="1"]')
  );

  assert.ok(
    collectText(env.section)
      .includes("janvier 2027")
  );
});

// ==================================================
// TEST 6 - PROTECTION XSS
// ==================================================

test("Les balises HTML des tâches restent du texte", () => {
  const env = createEnvironment();

  const event = env.find(
    '[data-cal-edit="1"]'
  );

  assert.ok(
    collectText(event)
      .includes("<b>Tâche fictive</b>")
  );
});

// ==================================================
// TEST 7 - AFFICHAGE DES EVENEMENTS
// ==================================================

test("Les événements sont triés et les rendez-vous identifiés", () => {
  const env = createEnvironment();

  const events = env.all("calendar-event");

  assert.equal(events.length, 2);

  assert.equal(
    events[0].dataset.calEdit,
    "1"
  );

  assert.equal(
    events[1].dataset.calEdit,
    "2"
  );

  assert.ok(
    hasClass(events[1], "appointment")
  );
});

// ==================================================
// TEST 8 - CREATION DE TACHES ET RENDEZ-VOUS
// ==================================================

test("Les boutons de création ouvrent le bon formulaire", () => {
  const env = createEnvironment();

  env.click(
    env.find('[data-cal-add="task"]')
  );

  env.click(
    env.find('[data-cal-add="appointment"]')
  );

  assert.equal(
    env.dialogCalls[0][0],
    "task"
  );

  assert.equal(
    env.dialogCalls[1][0],
    "appointment"
  );
});

// ==================================================
// TEST 9 - CREATION A UNE DATE PRECISE
// ==================================================

test("Une tâche peut être créée à une date précise", () => {
  const env = createEnvironment();

  env.click(
    env.find('[data-cal-date="2026-12-20"]')
  );

  assert.equal(
    env.dialogCalls[0][0],
    "task"
  );

  assert.equal(
    env.dialogCalls[0][1],
    null
  );

  assert.equal(
    env.dialogCalls[0][2],
    "2026-12-20"
  );
});

// ==================================================
// TEST 10 - MODIFICATION DES EVENEMENTS
// ==================================================

test("La modification distingue tâches et rendez-vous", () => {
  const env = createEnvironment();

  env.click(
    env.find('[data-cal-edit="1"]')
  );

  env.click(
    env.find('[data-cal-edit="2"]')
  );

  assert.equal(
    env.dialogCalls[0][0],
    "task"
  );

  assert.equal(
    env.dialogCalls[0][1].id,
    1
  );

  assert.equal(
    env.dialogCalls[1][0],
    "appointment"
  );

  assert.equal(
    env.dialogCalls[1][1].id,
    2
  );
});

// ==================================================
// TEST 11 - VALIDATION DES DATES
// ==================================================

test("Une date impossible ne déclenche pas de formulaire", () => {
  const env = createEnvironment();

  const button = env.find(
    '[data-cal-date="2026-12-20"]'
  );

  button.dataset.calDate = "2026-02-31";

  env.click(button);

  assert.equal(
    env.dialogCalls.length,
    0
  );
});

// ==================================================
// TEST 12 - SYNCHRONISATION
// ==================================================

test("Le calendrier se synchronise après une modification", () => {
  const env = createEnvironment();

  env.db.tasks.push({
    id: 3,
    title: "Nouvelle tâche fictive",
    date: "2026-12-16",
    time: "10:00",
    type: "Relance",
    done: false,
  });

  env.update();

  assert.equal(
    env.all("calendar-event").length,
    3
  );

  assert.ok(
    env.find('[data-cal-edit="3"]')
  );

  assert.ok(
    collectText(env.section)
      .includes("Nouvelle tâche fictive")
  );
});
