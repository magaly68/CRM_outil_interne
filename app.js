const key = "claircrm-data-v2",
  today = new Date().toISOString().slice(0, 10),
  stages = ["Prospection", "Qualification", "Proposition", "Gagnée"];

const seed = {
  contacts: [
    {
      id: 1,
      name: "Sophie Martin",
      company: "Studio M.",
      email: "sophie@studiom.fr",
      phone: "06 12 34 56 78",
    },
    {
      id: 2,
      name: "Thomas Bernard",
      company: "Atelier Nord",
      email: "thomas@ateliernord.fr",
      phone: "06 83 21 45 90",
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
      title: "Refonte de site vitrine",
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
// CHARGEMENT ET SAUVEGARDE DES DONNEES
// ==================================================

function loadDatabase() {
  const stored = localStorage.getItem(key);

  if (stored === null) return seed;

  const data = JSON.parse(stored);

  for (const name of [
    "contacts",
    "opportunities",
    "tasks",
    "projects",
  ]) {
    if (!Array.isArray(data?.[name])) {
      throw new Error(
        `Stockage ClairCRM incompatible : ${name}. Aucune donnée écrasée.`
      );
    }
  }

  return data;
}

let db = loadDatabase(),
  selectedProject = db.projects[0]?.id,
  taskFilter = "all",
  formType = "",
  editing = null;

const save = () => {
    localStorage.setItem(key, JSON.stringify(db));
    document.dispatchEvent(
      new CustomEvent("claircrm:updated")
    );
  },
  money = (n) =>
    new Intl.NumberFormat("fr-FR", {
      style: "currency",
      currency: "EUR",
      maximumFractionDigits: 0,
    }).format(n),
  date = (d) =>
    new Intl.DateTimeFormat("fr-FR", {
      day: "numeric",
      month: "short",
    }).format(new Date(d + "T12:00"));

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
// TABLEAU DE BORD
// ==================================================

function renderDashboard() {
  const open = db.opportunities.filter(
      (o) => o.stage !== "Gagnée"
    ),
    total = open.reduce(
      (a, o) => a + Number(o.amount),
      0
    );

  metrics.innerHTML = [
    ["Contacts", db.contacts.length],
    ["Opportunités", open.length],
    ["Pipeline", money(total)],
    [
      "Tâches ouvertes",
      db.tasks.filter((t) => !t.done).length,
    ],
  ]
    .map(
      (x) =>
        `<div class="zs-card metric">
          <p>${x[0]}</p>
          <strong>${x[1]}</strong>
        </div>`
    )
    .join("");

  dashboardOpportunities.innerHTML = open
    .map(
      (o) =>
        `<div class="opportunity-row">
          <div>
            <strong>${o.title}</strong>
            <small>${o.company}</small>
          </div>
          <div class="amount">
            ${money(o.amount)}
          </div>
        </div>`
    )
    .join("");

  dashboardTasks.innerHTML = db.tasks
    .filter((t) => !t.done)
    .slice(0, 5)
    .map(
      (t) =>
        `<div class="task-mini">
          <div class="due">
            <span>${date(t.date).split(" ")[0]}</span>
            ${date(t.date).split(" ")[1]}
          </div>
          <div class="task-content">
            <strong>${t.title}</strong>
            <small>
              ${t.type}${t.time ? ` · ${t.time}` : ""}
            </small>
          </div>
        </div>`
    )
    .join("");
}

// ==================================================
// CONTACTS - AFFICHAGE SECURISE CONTRE LES XSS
// ==================================================

function renderContacts() {
  const q = contactSearch.value.toLowerCase();

  const rows = db.contacts.filter((c) =>
    Object.values(c)
      .join(" ")
      .toLowerCase()
      .includes(q)
  );

  contactCount.textContent = `${rows.length} contact(s)`;

  const fragment = document.createDocumentFragment();

  rows.forEach((c) => {
    const tr = document.createElement("tr");

    // Identité du contact

    const nameCell = document.createElement("td");

    const contactCell = document.createElement("div");
    contactCell.className = "contact-cell";

    const avatar = document.createElement("div");
    avatar.className = "avatar";

    avatar.textContent = String(c.name ?? "")
      .trim()
      .split(/\s+/)
      .map((word) => word.charAt(0))
      .join("");

    const name = document.createElement("strong");
    name.textContent = c.name ?? "";

    contactCell.append(avatar, name);
    nameCell.append(contactCell);
    tr.append(nameCell);

    // Entreprise, email et téléphone

    [c.company, c.email, c.phone].forEach((value) => {
      const td = document.createElement("td");

      td.textContent = value ?? "";

      tr.append(td);
    });

    // Boutons d'action

    const actionsCell = document.createElement("td");

    const editButton = document.createElement("button");

    editButton.type = "button";
    editButton.className = "icon-button";
    editButton.title = "Modifier";

    editButton.setAttribute(
      "aria-label",
      "Modifier le contact"
    );

    editButton.dataset.edit = "contact";
    editButton.dataset.id = String(c.id);
    editButton.textContent = "✎";

    const deleteButton = document.createElement("button");

    deleteButton.type = "button";
    deleteButton.className = "icon-button";
    deleteButton.title = "Supprimer";

    deleteButton.setAttribute(
      "aria-label",
      "Supprimer le contact"
    );

    deleteButton.dataset.del = "contacts";
    deleteButton.dataset.id = String(c.id);
    deleteButton.textContent = "×";

    actionsCell.append(editButton, deleteButton);

    tr.append(actionsCell);
    fragment.append(tr);
  });

  contactsTable.replaceChildren(fragment);
}

// ==================================================
// OPPORTUNITES
// ==================================================

function renderOpportunities() {
  pipeline.innerHTML = stages
    .map((s) => {
      const items = db.opportunities.filter(
        (o) => o.stage === s
      );

      return `
        <div class="stage-column">
          <div class="stage-title">
            ${s}
            <span>${items.length}</span>
          </div>

          ${
            items
              .map(
                (o) => `
                  <article class="deal-card">
                    <strong>${o.title}</strong>
                    <p>${o.company}</p>

                    <div class="deal-footer">
                      <span>${money(o.amount)}</span>

                      <button
                        class="icon-button"
                        data-del="opportunities"
                        data-id="${o.id}"
                      >
                        ×
                      </button>
                    </div>
                  </article>
                `
              )
              .join("") ||
            '<div class="empty">Aucune opportunité</div>'
          }
        </div>
      `;
    })
    .join("");
}

// ==================================================
// TACHES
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

  taskList.innerHTML =
    list
      .map(
        (t) => `
          <div class="task-item ${t.done ? "done" : ""}">

            <input
              class="check"
              type="checkbox"
              data-task="${t.id}"
              ${t.done ? "checked" : ""}
            >

            <div class="task-content">
              <strong>${t.title}</strong>

              <small>
                ${t.type}${t.time ? ` · ${t.time}` : ""}
              </small>
            </div>

            <span class="task-date">
              ${date(t.date)}
            </span>

            <button
              class="icon-button"
              title="Modifier"
              data-edit="task"
              data-id="${t.id}"
            >
              ✎
            </button>
          </div>
        `
      )
      .join("") ||
    '<div class="empty">Aucune tâche.</div>';

  taskBadge.textContent = db.tasks.filter(
    (t) => !t.done
  ).length;
}

// ==================================================
// PROJETS
// ==================================================

function renderProjects() {
  const p = db.projects.find(
    (x) => x.id === selectedProject
  );

  projectList.innerHTML = db.projects
    .map(
      (x) => `
        <button
          class="project-card ${
            x.id === selectedProject ? "selected" : ""
          }"
          data-project="${x.id}"
        >
          <strong>${x.name}</strong>
          <small>${x.status}</small>
        </button>
      `
    )
    .join("");

  projectDetail.innerHTML = p
    ? `
      <p class="label">${p.status}</p>
      <h3>${p.name}</h3>
      <p>${p.description || ""}</p>
    `
    : '<div class="empty">Créez un projet pour commencer.</div>';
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
// DEFINITION DES CHAMPS DES FORMULAIRES
// ==================================================

function fields(type) {
  return (
    {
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
        ["opportunityId", "opportunité associée", "select"],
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
    }[type] || []
  );
}

// ==================================================
// FORMULAIRES - PROTECTION CONTRE LES XSS
// ==================================================

function dialog(type, record = null, presetDate = "") {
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

  const fragment = document.createDocumentFragment();

  fields(type).forEach(
    ([name, label, input, required]) => {
      const value =
        record?.[name] ??
        (
          name === "date"
            ? presetDate || today
            : name === "time"
              ? "09:00"
              : type === "appointment" && name === "type"
                ? "Rendez-vous"
                : ""
        );

      // Création du label

      const labelElement =
        document.createElement("label");

      labelElement.textContent = label;

      let field;

      // Création des listes déroulantes

      if (input === "select") {
        field = document.createElement("select");

        const options =
          name === "stage" ? stages : [];

        options.forEach((v) => {
          const option =
            document.createElement("option");

          option.value = v;
          option.textContent = v;
          option.selected = v === value;

          field.append(option);
        });
      } else {
        // Création des champs de saisie

        field = document.createElement("input");

        field.type = input;
        field.value = String(value ?? "");
      }

      field.name = name;
      field.required = Boolean(required);

      labelElement.append(field);
      fragment.append(labelElement);
    }
  );

  formFields.replaceChildren(fragment);

  formDialog.showModal();
}

// ==================================================
// GESTION DES EVENEMENTS DE CLIC
// ==================================================

document.addEventListener("click", (e) => {
  // Navigation

  const nav = e.target.closest("[data-view]");

  if (nav) {
    document
      .querySelectorAll(".view,.nav-link")
      .forEach((x) =>
        x.classList.remove("active")
      );

    nav.classList.add("active");

    document
      .getElementById(nav.dataset.view)
      ?.classList.add("active");

    pageTitle.textContent =
      {
        dashboard: "Bonjour, Magaly",
        contacts: "Contacts",
        opportunities: "Opportunités",
        projects: "Projets",
        tasks: "Tâches",
        calendar: "Calendrier",
      }[nav.dataset.view] || "ClairCRM";
  }

  // Création

  const add = e.target.closest("[data-add]");

  if (add) dialog(add.dataset.add);

  if (e.target.id === "quickAdd") {
    dialog("contact");
  }

  // Sélection d'un projet

  const p = e.target.closest("[data-project]");

  if (p) {
    selectedProject = Number(p.dataset.project);

    renderProjects();
  }

  // Suppression

  const del = e.target.closest("[data-del]");

  if (del) {
    db[del.dataset.del] =
      db[del.dataset.del].filter(
        (x) => x.id != del.dataset.id
      );

    save();
    render();
  }

  // Modification

  const edit = e.target.closest("[data-edit]");

  if (edit) {
    const items =
      edit.dataset.edit === "contact"
        ? db.contacts
        : db.tasks;

    dialog(
      edit.dataset.edit,
      items.find(
        (x) => x.id == edit.dataset.id
      )
    );
  }

  // Filtres des tâches

  const filter = e.target.closest("[data-filter]");

  if (filter) {
    taskFilter = filter.dataset.filter;

    document
      .querySelectorAll(".filter")
      .forEach((x) =>
        x.classList.toggle(
          "active",
          x === filter
        )
      );

    renderTasks();
  }
});

// ==================================================
// MODIFICATION DE L'ETAT DES TACHES
// ==================================================

document.addEventListener("change", (e) => {
  if (e.target.dataset.task) {
    db.tasks.find(
      (t) => t.id == e.target.dataset.task
    ).done = e.target.checked;

    save();
    render();
  }
});

// ==================================================
// RECHERCHE DES CONTACTS
// ==================================================

contactSearch.addEventListener(
  "input",
  renderContacts
);

// ==================================================
// ENREGISTREMENT DES FORMULAIRES
// ==================================================

entityForm.addEventListener("submit", (e) => {
  e.preventDefault();

  const values = Object.fromEntries(
    new FormData(entityForm)
  );

  if (editing) {
    Object.assign(editing, values);
  } else if (formType === "contact") {
    db.contacts.push({
      ...values,
      id: Date.now(),
    });
  } else if (formType === "opportunity") {
    db.opportunities.push({
      ...values,
      id: Date.now(),
      amount: Number(values.amount),
      contact: "",
    });
  } else if (
    formType === "task" ||
    formType === "appointment"
  ) {
    db.tasks.push({
      ...values,
      id: Date.now(),
      done: false,
      kind: formType,
    });
  } else if (formType === "project") {
    db.projects.push({
      ...values,
      id: Date.now(),
      status: "En cours",
    });

    selectedProject =
      db.projects.at(-1).id;
  }

  editing = null;

  save();
  formDialog.close();
  render();
});

// ==================================================
// INITIALISATION DE CLAIRCRM
// ==================================================

render();
