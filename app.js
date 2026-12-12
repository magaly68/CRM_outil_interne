// ==================================================
// CONFIGURATION
// ==================================================

function localIso(d = new Date()) {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

const key = "claircrm-data-v2";
const today = localIso();

const stages = [
  "Prospection",
  "Qualification",
  "Proposition",
  "Gagnée",
];

// ==================================================
// DONNEES DE DEMONSTRATION
// ==================================================

const seed = {
  contacts: [
    {
      id: 1,
      name: "Sophie Martin",
      company: "Studio M.",
      email: "sophie@example.com",
      phone: "0100000001",
    },
    {
      id: 2,
      name: "Thomas Bernard",
      company: "Atelier Nord",
      email: "thomas@example.com",
      phone: "0100000002",
    },
  ],

  opportunities: [
    {
      id: 1,
      title: "Refonte site vitrine",
      contact: "",
      company: "",
      amount: 4800,
      stage: "Qualification",
    },
    {
      id: 2,
      title: "Accompagnement SEO",
      contact: "",
      company: "",
      amount: 3200,
      stage: "Proposition",
    },
  ],

  tasks: [
    {
      id: 1,
      title: "Préparer la proposition",
      date: today,
      time: "09:00",
      type: "Opportunité",
      linkedTo: {
        type: "opportunity",
        id: 1,
      },
      done: false,
    },
    {
      id: 2,
      title: "Appeler",
      date: today,
      time: "14:00",
      type: "Relance",
      done: false,
    },
  ],

  projects: [
    {
      id: 1,
      name: "Refonte de site vitrine",
      description: "",
      status: "En cours",
      contact: "",
      compagny: "",
      amount: 4800,
      stage: "qualification",
      createAt: "2026-09-01",
      lastContact: "2026-09-05",
      nextAction: "Relancer après devis",
      probability: 70,
    },
  ],
};

// ==================================================
// CHARGEMENT DES DONNEES
// ==================================================

function loadDatabase() {
  const stored = localStorage.getItem(key);

  if (stored === null) {
    return structuredClone(seed);
  }

  const data = JSON.parse(stored);

  for (const name of [
    "contacts",
    "opportunities",
    "tasks",
    "projects",
  ]) {
    if (
      !Array.isArray(data?.[name]) ||
      data[name].some(
        (item) =>
          !item ||
          typeof item !== "object" ||
          Array.isArray(item)
      )
    ) {
      throw new Error(
        `Stockage ClairCRM incompatible : ${name}. ` +
        "Aucune donnée écrasée."
      );
    }
  }

  return data;
}

let db = loadDatabase();

let lastSavedDatabase = structuredClone(db);

let selectedProject = db.projects[0]?.id;
let taskFilter = "all";
let formType = "";
let editing = null;

// ==================================================
// SAUVEGARDE
// ==================================================

function save() {
  try {
    localStorage.setItem(
      key,
      JSON.stringify(db)
    );
  } catch (error) {
    console.error(
      "ClairCRM : sauvegarde impossible.",
      error
    );

    db = structuredClone(lastSavedDatabase);

    alert(
      "Impossible d'enregistrer les modifications. " +
      "Les dernières données enregistrées sont conservées."
    );

    return false;
  }

  lastSavedDatabase = structuredClone(db);

  document.dispatchEvent(
    new CustomEvent("claircrm:updated")
  );

  return true;
}

// ==================================================
// FORMATAGE
// ==================================================

const money = (n) => {
  const amount = Number(n);

  if (!Number.isFinite(amount)) {
    return "Montant invalide";
  }

  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 2,
  }).format(amount);
};

function date(d) {
  if (
    typeof d !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(d)
  ) {
    return "Date invalide";
  }

  const parsed = new Date(`${d}T12:00:00`);

  if (
    Number.isNaN(parsed.getTime()) ||
    localIso(parsed) !== d
  ) {
    return "Date invalide";
  }

  return new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "short",
  }).format(parsed);
}

// ==================================================
// REFERENCES EXPLICITES AU DOM
// ==================================================

function getElement(id) {
  const node = document.getElementById(id);

  if (!node) {
    throw new Error(
      `ClairCRM : élément HTML introuvable : ${id}`
    );
  }

  return node;
}

const currentDate = getElement("currentDate");
const metrics = getElement("metrics");

const dashboardOpportunities =
  getElement("dashboardOpportunities");

const dashboardTasks =
  getElement("dashboardTasks");

const contactSearch = getElement("contactSearch");
const contactCount = getElement("contactCount");
const contactsTable = getElement("contactsTable");
const pipeline = getElement("pipeline");

const taskList = getElement("taskList");
const taskBadge = getElement("taskBadge");

const projectList = getElement("projectList");
const projectDetail = getElement("projectDetail");

const formDialog = getElement("formDialog");
const formFields = getElement("formFields");
const dialogTitle = getElement("dialogTitle");
const entityForm = getElement("entityForm");
const pageTitle = getElement("pageTitle");

// ==================================================
// OUTILS DE CREATION SECURISEE DU DOM
// ==================================================

function createNode(tag, className = "", text = null) {
  const node = document.createElement(tag);

  if (className) {
    node.className = className;
  }

  if (text !== null && text !== undefined) {
    node.textContent = String(text);
  }

  return node;
}

function createButton(className, text) {
  const button = createNode(
    "button",
    className,
    text
  );

  button.type = "button";

  return button;
}

function createIconButton(
  text,
  label,
  dataset = {}
) {
  const button = createButton(
    "icon-button",
    text
  );

  button.title = label;

  button.setAttribute(
    "aria-label",
    label
  );

  for (const [name, value] of Object.entries(dataset)) {
    button.dataset[name] = String(value);
  }

  return button;
}

function emptyMessage(text) {
  return createNode("div", "empty", text);
}

function nextEntityId() {
  let id = Date.now();

  const collections = [
    db.contacts,
    db.opportunities,
    db.tasks,
    db.projects,
  ];

  while (
    collections.some((items) =>
      items.some(
        (item) => String(item.id) === String(id)
      )
    )
  ) {
    id++;
  }

  return id;
}

// ==================================================
// DATE DU JOUR
// ==================================================

currentDate.textContent = new Intl.DateTimeFormat(
  "fr-FR",
  {
    weekday: "long",
    day: "numeric",
    month: "long",
  }
)
  .format(new Date())
  .toUpperCase();

// ==================================================
// TABLEAU DE BORD SECURISE
// ==================================================

function renderDashboard() {
  const open = db.opportunities.filter(
    (o) => o.stage !== "Gagnée"
  );

  const total = open.reduce((sum, o) => {
    const amount = Number(o.amount);

    return sum + (
      Number.isFinite(amount)
        ? amount
        : 0
    );
  }, 0);

  const indicators = [
    ["Contacts", db.contacts.length],
    ["Opportunités", open.length],
    ["Pipeline", money(total)],
    [
      "Tâches ouvertes",
      db.tasks.filter((t) => !t.done).length,
    ],
  ];

  const metricFragment =
    document.createDocumentFragment();

  for (const [label, value] of indicators) {
    const metric = createNode(
      "div",
      "zs-card metric"
    );

    metric.append(
      createNode("p", "", label),
      createNode("strong", "", value)
    );

    metricFragment.append(metric);
  }

  metrics.replaceChildren(metricFragment);

  // Opportunités ouvertes

  const opportunityFragment =
    document.createDocumentFragment();

  for (const o of open) {
    const row = createNode(
      "div",
      "opportunity-row"
    );

    const identity = createNode("div");

    identity.append(
      createNode(
        "strong",
        "",
        o.title ?? ""
      ),
      createNode(
        "small",
        "",
        o.company ?? ""
      )
    );

    row.append(
      identity,
      createNode(
        "div",
        "amount",
        money(o.amount)
      )
    );

    opportunityFragment.append(row);
  }

  dashboardOpportunities.replaceChildren(
    opportunityFragment
  );

  // Tâches ouvertes

  const taskFragment =
    document.createDocumentFragment();

  const upcoming = db.tasks
    .filter((t) => !t.done)
    .slice(0, 5);

  for (const t of upcoming) {
    const row = createNode(
      "div",
      "task-mini"
    );

    const due = createNode("div", "due");
    const formattedDate = date(t.date);

    if (formattedDate === "Date invalide") {
      due.textContent = formattedDate;
    } else {
      const [day, ...rest] =
        formattedDate.split(" ");

      due.append(
        createNode("span", "", day),
        document.createTextNode(
          rest.join(" ")
        )
      );
    }

    const content = createNode(
      "div",
      "task-content"
    );

    content.append(
      createNode(
        "strong",
        "",
        t.title ?? ""
      ),
      createNode(
        "small",
        "",
        `${t.type ?? ""}${t.time ? ` · ${t.time}` : ""}`
      )
    );

    row.append(due, content);

    taskFragment.append(row);
  }

  dashboardTasks.replaceChildren(taskFragment);
}

// ==================================================
// CONTACTS SECURISES
// ==================================================

function renderContacts() {
  const q = contactSearch.value.toLowerCase();

  const rows = db.contacts.filter((c) =>
    Object.values(c)
      .join(" ")
      .toLowerCase()
      .includes(q)
  );

  contactCount.textContent =
    `${rows.length} contact(s)`;

  const fragment =
    document.createDocumentFragment();

  for (const c of rows) {
    const tr = createNode("tr");

    const nameCell = createNode("td");

    const contactCell = createNode(
      "div",
      "contact-cell"
    );

    const initials = String(c.name ?? "")
      .trim()
      .split(/\s+/)
      .map((word) => word.charAt(0))
      .join("");

    const avatar = createNode(
      "div",
      "avatar",
      initials
    );

    const name = createNode(
      "strong",
      "",
      c.name ?? ""
    );

    contactCell.append(avatar, name);
    nameCell.append(contactCell);
    tr.append(nameCell);

    for (const value of [
      c.company,
      c.email,
      c.phone,
    ]) {
      tr.append(
        createNode("td", "", value ?? "")
      );
    }

    const actions = createNode("td");

    const edit = createIconButton(
      "✎",
      "Modifier le contact",
      {
        edit: "contact",
        id: c.id,
      }
    );

    const remove = createIconButton(
      "×",
      "Supprimer le contact",
      {
        del: "contacts",
        id: c.id,
      }
    );

    actions.append(edit, remove);
    tr.append(actions);
    fragment.append(tr);
  }

  contactsTable.replaceChildren(fragment);
}

// ==================================================
// OPPORTUNITES SECURISEES
// ==================================================

function renderOpportunities() {
  const fragment =
    document.createDocumentFragment();

  for (const stage of stages) {
    const items = db.opportunities.filter(
      (o) => o.stage === stage
    );

    const column = createNode(
      "div",
      "stage-column"
    );

    const heading = createNode(
      "div",
      "stage-title",
      stage
    );

    heading.append(
      createNode(
        "span",
        "",
        items.length
      )
    );

    column.append(heading);

    for (const o of items) {
      const card = createNode(
        "article",
        "deal-card"
      );

      const footer = createNode(
        "div",
        "deal-footer"
      );

      const remove = createIconButton(
        "×",
        "Supprimer l'opportunité",
        {
          del: "opportunities",
          id: o.id,
        }
      );

      footer.append(
        createNode(
          "span",
          "",
          money(o.amount)
        ),
        remove
      );

      card.append(
        createNode(
          "strong",
          "",
          o.title ?? ""
        ),
        createNode(
          "p",
          "",
          o.company ?? ""
        ),
        footer
      );

      column.append(card);
    }

    if (!items.length) {
      column.append(
        emptyMessage("Aucune opportunité")
      );
    }

    fragment.append(column);
  }

  pipeline.replaceChildren(fragment);
}

// ==================================================
// TACHES SECURISEES
// ==================================================

function renderTasks() {
  const list = db.tasks.filter(
    (t) =>
      taskFilter === "all" ||
      (
        taskFilter === "today" &&
        t.date === today
      ) ||
      (
        taskFilter === "late" &&
        t.date < today &&
        !t.done
      )
  );

  const fragment =
    document.createDocumentFragment();

  for (const t of list) {
    const row = createNode(
      "div",
      t.done
        ? "task-item done"
        : "task-item"
    );

    const check = createNode(
      "input",
      "check"
    );

    check.type = "checkbox";
    check.checked = Boolean(t.done);
    check.dataset.task = String(t.id);

    check.setAttribute(
      "aria-label",
      `Marquer la tâche ${t.title ?? ""} comme terminée`
    );

    const content = createNode(
      "div",
      "task-content"
    );

    content.append(
      createNode(
        "strong",
        "",
        t.title ?? ""
      ),
      createNode(
        "small",
        "",
        `${t.type ?? ""}${t.time ? ` · ${t.time}` : ""}`
      )
    );

    const taskDate = createNode(
      "span",
      "task-date",
      date(t.date)
    );

    const edit = createIconButton(
      "✎",
      "Modifier la tâche",
      {
        edit: "task",
        id: t.id,
      }
    );

    row.append(
      check,
      content,
      taskDate,
      edit
    );

    fragment.append(row);
  }

  if (!list.length) {
    fragment.append(
      emptyMessage("Aucune tâche.")
    );
  }

  taskList.replaceChildren(fragment);

  taskBadge.textContent = db.tasks.filter(
    (t) => !t.done
  ).length;
}

// ==================================================
// PROJETS SECURISES
// ==================================================

function renderProjects() {
  if (
    !db.projects.some(
      (p) => String(p.id) === String(selectedProject)
    )
  ) {
    selectedProject = db.projects[0]?.id;
  }

  const selected = db.projects.find(
    (p) => String(p.id) === String(selectedProject)
  );

  const fragment =
    document.createDocumentFragment();

  for (const p of db.projects) {
    const active =
      String(p.id) === String(selectedProject);

    const card = createButton(
      active
        ? "project-card selected"
        : "project-card",
      ""
    );

    card.dataset.project = String(p.id);

    card.setAttribute(
      "aria-pressed",
      String(active)
    );

    card.append(
      createNode(
        "strong",
        "",
        p.name ?? p.title ?? ""
      ),
      createNode(
        "small",
        "",
        p.status ?? ""
      )
    );

    fragment.append(card);
  }

  projectList.replaceChildren(fragment);

  if (!selected) {
    projectDetail.replaceChildren(
      emptyMessage(
        "Créez un projet pour commencer."
      )
    );

    return;
  }

  projectDetail.replaceChildren(
    createNode(
      "p",
      "label",
      selected.status ?? ""
    ),
    createNode(
      "h3",
      "",
      selected.name ?? selected.title ?? ""
    ),
    createNode(
      "p",
      "",
      selected.description ?? ""
    )
  );
}

// ==================================================
// RENDU GENERAL
// ==================================================

function render() {
  renderDashboard();
  renderContacts();
  renderOpportunities();
  renderTasks();
  renderProjects();
}

// ==================================================
// DEFINITION DES FORMULAIRES
// ==================================================

function fields(type) {
  const definitions = {
    contact: [
      ["name", "Nom complet", "text", 1],
      ["company", "Entreprise", "text"],
      ["email", "E-mail", "email"],
      ["phone", "Téléphone", "tel"],
    ],

    opportunity: [
      ["title", "Intitulé", "text", 1],
      ["company", "Entreprise", "text"],
      ["amount", "Montant (€)", "number", 1],
      ["stage", "Étape", "select"],
    ],

    task: [
      ["title", "Tâche", "text", 1],
      ["type", "Type", "text"],
      ["date", "Échéance", "date", 1],
      ["time", "Heure", "time"],
      [
        "opportunityId",
        "Opportunité associée",
        "select",
      ],
    ],

    appointment: [
      ["title", "Rendez-vous", "text", 1],
      ["type", "Type", "text"],
      ["date", "Date", "date", 1],
      ["time", "Heure", "time", 1],
    ],

    project: [
      ["name", "Nom du projet", "text", 1],
      ["description", "Description", "text"],
    ],
  };

  return Object.hasOwn(definitions, type)
    ? definitions[type]
    : [];
}

// ==================================================
// TYPES ET COLLECTIONS
// ==================================================

function collectionForType(type) {
  const collections = {
    contact: "contacts",
    opportunity: "opportunities",
    task: "tasks",
    appointment: "tasks",
    project: "projects",
  };

  return Object.hasOwn(collections, type)
    ? collections[type]
    : null;
}

// ==================================================
// FORMULAIRES SECURISES
// ==================================================

function dialog(
  type,
  record = null,
  presetDate = ""
) {
  if (!collectionForType(type)) {
    console.warn("Type de formulaire invalide.");
    return;
  }

  if (formDialog.open) return;

  formType = type;
  editing = record;

  const names = {
    contact: "contact",
    opportunity: "opportunité",
    task: "tâche",
    appointment: "rendez-vous",
    project: "projet",
  };

  dialogTitle.textContent =
    `${record ? "Modifier" : "Nouveau"} ${names[type]}`;

  const fragment =
    document.createDocumentFragment();

  for (const [name, label, input, required] of fields(type)) {
    const value =
      record?.[name] ??
      (
        name === "opportunityId" &&
        record?.linkedTo?.type === "opportunity"
          ? record.linkedTo.id
          : name === "date"
            ? presetDate || localIso()
            : name === "time"
              ? "09:00"
              : type === "appointment" && name === "type"
                ? "Rendez-vous"
                : ""
      );

    const labelElement = createNode(
      "label",
      "",
      label
    );

    let field;

    if (input === "select") {
      field = createNode("select");

      let options = [];

      if (name === "stage") {
        options = stages.map((stage) => ({
          value: stage,
          label: stage,
        }));
      }

      if (name === "opportunityId") {
        options = [
          {
            value: "",
            label: "Aucune opportunité",
          },
          ...db.opportunities.map((o) => ({
            value: String(o.id),
            label: `${o.title ?? ""} — ${o.company ?? ""}`,
          })),
        ];

        if (
          value !== "" &&
          !options.some(
            (option) =>
              String(option.value) === String(value)
          )
        ) {
          options.push({
            value: String(value),
            label: "Opportunité liée introuvable",
          });
        }
      }

      for (const item of options) {
        const option = createNode(
          "option",
          "",
          item.label
        );

        option.value = String(item.value);

        option.selected =
          String(item.value) === String(value);

        field.append(option);
      }
    } else {
      field = createNode("input");

      field.type = input;
      field.value = String(value ?? "");

      if (input === "number") {
        field.min = "0";
        field.step = "0.01";
      }
    }

    field.name = name;
    field.required = Boolean(required);

    labelElement.append(field);
    fragment.append(labelElement);
  }

  formFields.replaceChildren(fragment);

  formDialog.showModal();
}

// ==================================================
// SUPPRESSION CONTROLEE
// ==================================================

function deleteEntity(collection, id) {
  const allowed = [
    "contacts",
    "opportunities",
    "tasks",
    "projects",
  ];

  if (!allowed.includes(collection)) {
    return;
  }

  const item = db[collection].find(
    (entry) => String(entry.id) === String(id)
  );

  if (!item) return;

  const label = item.name ?? item.title ?? "";

  if (
    !confirm(
      `Supprimer définitivement « ${label} » ?`
    )
  ) {
    return;
  }

  // Empêcher la suppression d'une opportunité liée

  if (
    collection === "opportunities" &&
    db.tasks.some(
      (task) =>
        String(task.opportunityId ?? "") === String(id) ||
        (
          task.linkedTo?.type === "opportunity" &&
          String(task.linkedTo.id) === String(id)
        )
    )
  ) {
    alert(
      "Cette opportunité est associée à une tâche. " +
      "Retire d'abord cette association."
    );

    return;
  }

  db[collection] = db[collection].filter(
    (entry) => String(entry.id) !== String(id)
  );

  save();
  render();
}

// ==================================================
// GESTION DES EVENEMENTS
// ==================================================

document.addEventListener("click", (e) => {
  if (!(e.target instanceof Element)) {
    return;
  }

  // Navigation

  const nav = e.target.closest("[data-view]");

  if (nav) {
    const target = document.getElementById(
      nav.dataset.view
    );

    if (
      target &&
      target.classList.contains("view")
    ) {
      document
        .querySelectorAll(".view,.nav-link")
        .forEach((node) =>
          node.classList.remove("active")
        );

      target.classList.add("active");

      document
        .querySelectorAll(".nav-link")
        .forEach((link) => {
          link.classList.toggle(
            "active",
            link.dataset.view === nav.dataset.view
          );
        });

      const titles = {
        dashboard: "Bonjour, Magaly",
        contacts: "Contacts",
        opportunities: "Opportunités",
        projects: "Projets",
        tasks: "Tâches",
        calendar: "Calendrier",
        billing: "Facturation",
        clients: "Clients",
        kanban: "Kanban",
        insights: "Indicateurs",
      };

      pageTitle.textContent =
        Object.hasOwn(titles, nav.dataset.view)
          ? titles[nav.dataset.view]
          : "ClairCRM";
    }
  }

  // Création

  const add = e.target.closest("[data-add]");

  if (
    add &&
    collectionForType(add.dataset.add)
  ) {
    dialog(add.dataset.add);
  }

  if (e.target.closest("#quickAdd")) {
    dialog("contact");
  }

  // Sélection d'un projet

  const project = e.target.closest("[data-project]");

  if (project) {
    const item = db.projects.find(
      (p) =>
        String(p.id) === project.dataset.project
    );

    if (item) {
      selectedProject = item.id;
      renderProjects();
    }
  }

  // Suppression

  const remove = e.target.closest("[data-del]");

  if (remove) {
    deleteEntity(
      remove.dataset.del,
      remove.dataset.id
    );

    return;
  }

  // Modification

  const edit = e.target.closest("[data-edit]");

  if (edit) {
    let type = edit.dataset.edit;

    const collection = collectionForType(type);

    if (!collection) return;

    const item = db[collection].find(
      (entry) =>
        String(entry.id) === edit.dataset.id
    );

    if (!item) {
      console.warn("Élément introuvable.");
      return;
    }

    if (
      type === "task" &&
      (
        item.kind === "appointment" ||
        item.type === "Rendez-vous"
      )
    ) {
      type = "appointment";
    }

    dialog(type, item);

    return;
  }

  // Filtres des tâches

  const filter = e.target.closest("[data-filter]");

  if (filter) {
    const value = filter.dataset.filter;

    if (
      !["all", "today", "late"].includes(value)
    ) {
      return;
    }

    taskFilter = value;

    document
      .querySelectorAll(".filter")
      .forEach((node) =>
        node.classList.toggle(
          "active",
          node === filter
        )
      );

    renderTasks();
  }
});

// ==================================================
// ETAT DES TACHES
// ==================================================

document.addEventListener("change", (e) => {
  if (!(e.target instanceof HTMLInputElement)) {
    return;
  }

  if (!e.target.dataset.task) return;

  const task = db.tasks.find(
    (t) => String(t.id) === e.target.dataset.task
  );

  if (!task) return;

  task.done = e.target.checked;

  save();
  render();
});

// ==================================================
// RECHERCHE DES CONTACTS
// ==================================================

contactSearch.addEventListener(
  "input",
  renderContacts
);

// ==================================================
// VALIDATION DES FORMULAIRES
// ==================================================

function validateValues(type, values) {
  const definitions = fields(type);

  for (const [name, label, input, required] of definitions) {
    const value = values[name];

    if (
      required &&
      String(value ?? "").trim() === ""
    ) {
      throw new Error(
        `Le champ « ${label} » est obligatoire.`
      );
    }

    if (input === "date" && value) {
      if (date(value) === "Date invalide") {
        throw new Error("Date invalide.");
      }
    }
  }

  if (type === "opportunity") {
    const amount = Number(values.amount);

    if (
      !/^\d+(?:\.\d{1,2})?$/.test(
        String(values.amount)
      ) ||
      !Number.isFinite(amount) ||
      amount < 0 ||
      !Number.isSafeInteger(
        Math.round(amount * 100)
      )
    ) {
      throw new Error("Montant invalide.");
    }

    if (!stages.includes(values.stage)) {
      throw new Error("Étape commerciale invalide.");
    }

    values.amount = amount;
  }

  if (type === "task" && values.opportunityId) {
    const exists = db.opportunities.some(
      (o) =>
        String(o.id) === String(values.opportunityId)
    );

    const originalId =
      editing?.opportunityId ??
      (
        editing?.linkedTo?.type === "opportunity"
          ? editing.linkedTo.id
          : ""
      );

    if (
      !exists &&
      String(originalId) !== String(values.opportunityId)
    ) {
      throw new Error(
        "Opportunité associée introuvable."
      );
    }
  }

  return values;
}

// ==================================================
// ENREGISTREMENT DES FORMULAIRES
// ==================================================

entityForm.addEventListener("submit", (e) => {
  e.preventDefault();

  const submitter = e.submitter;

  if (
    submitter?.value === "cancel" ||
    submitter?.value === "close" ||
    submitter?.classList.contains("close")
  ) {
    formDialog.close();
    return;
  }

  const collection = collectionForType(formType);

  if (!collection) return;

  if (!entityForm.reportValidity()) return;

  try {
    const submitted = new FormData(entityForm);

    const values = {};

    // Seuls les champs attendus sont acceptés

    for (const [name] of fields(formType)) {
      if (submitted.has(name)) {
        values[name] = String(
          submitted.get(name) ?? ""
        ).trim();
      }
    }

    validateValues(formType, values);

    // Association avec une opportunité

    if (formType === "task") {
      if (values.opportunityId) {
        const opportunity = db.opportunities.find(
          (o) =>
            String(o.id) === String(values.opportunityId)
        );

        values.linkedTo = {
          type: "opportunity",
          id: opportunity?.id ??
            editing?.linkedTo?.id ??
            values.opportunityId,
        };
      } else if (
        editing?.linkedTo?.type === "opportunity"
      ) {
        values.linkedTo = null;
      }
    }

    if (editing) {
      const current = db[collection].find(
        (entry) =>
          String(entry.id) === String(editing.id)
      );

      if (!current) {
        throw new Error(
          "Le document à modifier n'existe plus."
        );
      }

      Object.assign(current, values);

      if (formType === "appointment") {
        current.kind = "appointment";
      }
    } else {
      const item = {
        ...values,
        id: nextEntityId(),
      };

      if (formType === "opportunity") {
        item.contact = "";
      }

      if (
        formType === "task" ||
        formType === "appointment"
      ) {
        item.done = false;
        item.kind = formType;
      }

      if (formType === "project") {
        item.status = "En cours";
        selectedProject = item.id;
      }

      db[collection].push(item);
    }

    if (!save()) {
      if (editing) {
        editing = db[collection].find(
          (item) =>
            String(item.id) === String(editing.id)
        ) ?? null;
      }

      render();
      return;
    }

    formDialog.close();

    render();
  } catch (error) {
    console.error(error);
    alert(error.message);
  }
});

// ==================================================
// FERMETURE DU FORMULAIRE
// ==================================================

formDialog.addEventListener("close", () => {
  editing = null;
  formType = "";
});

// ==================================================
// INITIALISATION
// ==================================================

render();
