(() => {
  const enhancementToday = new Date().toISOString().slice(0, 10);

  const root = document.querySelector("main");
  const nav = document.querySelector(".sidebar nav");
  const topbar = document.querySelector(".topbar");

  if (!root || !nav || !topbar) {
    console.error("ClairCRM : structure HTML incomplète.");
    return;
  }

  // ==================================================
  // OUTILS DE CREATION SECURISEE DU DOM
  // ==================================================

  function el(tag, className = "", text = null, doc = document) {
    const node = doc.createElement(tag);

    if (className) node.className = className;
    if (text !== null) node.textContent = String(text);

    return node;
  }

  function heading(label, title) {
    const head = el("div", "section-head");
    const content = el("div");

    content.append(
      el("p", "label", label),
      el("h2", "", title)
    );

    head.append(content);

    return head;
  }

  // ==================================================
  // CREATION DES VUES
  // ==================================================

  function makeView(id, label, icon) {
    const link = el("a", "nav-link", `${icon} `);

    link.dataset.view = id;
    link.append(el("span", "", label));

    nav.append(link);

    const section = el("section", "view");

    section.id = id;

    root.insertBefore(
      section,
      document.getElementById("tasks")
    );

    return section;
  }

  const clients = makeView("clients", "Clients", "●");
  const kanban = makeView("kanban", "Kanban", "▦");
  const insights = makeView("insights", "Indicateurs", "◌");

  const currency = (value) =>
    new Intl.NumberFormat("fr-FR", {
      style: "currency",
      currency: "EUR",
      maximumFractionDigits: 0,
    }).format(value);

  // ==================================================
  // STOCKAGE DES ACTIVITES
  // ==================================================

  const activityKey = "claircrm-activities-v1";

  let activities =
    JSON.parse(localStorage.getItem(activityKey)) || [
      {
        id: 1,
        contact: 1,
        type: "Appel",
        text: "Premier échange sur les besoins du projet.",
        date: enhancementToday,
      },
    ];

  const saveActivities = () =>
    localStorage.setItem(
      activityKey,
      JSON.stringify(activities)
    );

  // ==================================================
  // FICHES CLIENTS - PROTECTION XSS
  // ==================================================

  function drawClients() {
    const grid = el("div", "client-grid");

    for (const c of db.contacts) {
      const related = db.opportunities.filter(
        (o) => o.company === c.company
      );

      const history = activities.filter(
        (a) => a.contact == c.id
      );

      const card = el("article", "client-card");
      const title = el("div", "client-title");

      const initials = String(c.name ?? "")
        .trim()
        .split(/\s+/)
        .map((word) => word.charAt(0))
        .join("");

      const identity = el("div");

      identity.append(
        el("h3", "", c.name ?? ""),
        el("small", "", c.company ?? "")
      );

      title.append(
        el("div", "avatar", initials),
        identity
      );

      // Informations commerciales

      const summary = el("div", "client-summary");

      summary.append(
        el(
          "span",
          "",
          `${related.length} opportunité(s)`
        ),
        el(
          "span",
          "",
          `${history.length} activité(s)`
        )
      );

      // Historique des activités

      const list = el("div", "activity-list");

      for (const a of history) {
        const item = el("div");

        item.append(
          el("strong", "", a.type ?? ""),
          el(
            "small",
            "",
            `${a.text ?? ""} · ${a.date ?? ""}`
          )
        );

        list.append(item);
      }

      if (!history.length) {
        list.append(
          el("small", "", "Aucune activité enregistrée.")
        );
      }

      // Bouton d'ajout de note

      const button = el(
        "button",
        "secondary add-activity",
        "+ Ajouter une note"
      );

      button.type = "button";
      button.dataset.contact = String(c.id);

      card.append(
        title,
        el(
          "p",
          "",
          `${c.email ?? ""} · ${c.phone ?? ""}`
        ),
        summary,
        list,
        button
      );

      grid.append(card);
    }

    clients.replaceChildren(
      heading("RELATION CLIENT", "Fiches clients"),
      grid
    );
  }

  // ==================================================
  // KANBAN - PROTECTION XSS
  // ==================================================

  function drawKanban() {
    const pipeline = el("div", "pipeline");

    stages.forEach((stage, index) => {
      const items = db.opportunities.filter(
        (o) => o.stage === stage
      );

      const column = el("div", "stage-column");

      const title = el(
        "div",
        "stage-title",
        stage
      );

      title.append(
        el("span", "", items.length)
      );

      column.append(title);

      for (const o of items) {
        const card = el("article", "deal-card");
        const footer = el("div", "deal-footer");

        footer.append(
          el("span", "", currency(o.amount))
        );

        if (index < stages.length - 1) {
          const button = el(
            "button",
            "secondary move-deal",
            "Avancer →"
          );

          button.type = "button";
          button.dataset.id = String(o.id);
          button.dataset.stage = stages[index + 1];

          footer.append(button);
        }

        card.append(
          el("strong", "", o.title ?? ""),
          el("p", "", o.company ?? ""),
          footer
        );

        column.append(card);
      }

      if (!items.length) {
        column.append(
          el("div", "empty", "Aucune opportunité")
        );
      }

      pipeline.append(column);
    });

    kanban.replaceChildren(
      heading("VISUALISATION", "Pipeline Kanban"),
      el(
        "p",
        "help",
        "Utilisez les boutons pour faire avancer une opportunité dans votre pipeline."
      ),
      pipeline
    );
  }

  // ==================================================
  // INDICATEURS
  // ==================================================

  function drawInsights() {
    const total = db.opportunities.reduce(
      (s, o) => s + Number(o.amount),
      0
    );

    const won = db.opportunities.filter(
      (o) => o.stage === "Gagnée"
    );

    const rate = db.opportunities.length
      ? Math.round(
          won.length / db.opportunities.length * 100
        )
      : 0;

    const late = db.tasks.filter(
      (t) => !t.done && t.date < enhancementToday
    ).length;

    const head = heading(
      "PILOTAGE",
      "Indicateurs clés"
    );

    const exportButton = el(
      "button",
      "secondary",
      "Exporter les données CSV"
    );

    exportButton.id = "exportData";
    exportButton.type = "button";

    head.append(exportButton);

    const grid = el("div", "insight-grid");

    const metrics = [
      ["Pipeline total", currency(total)],
      ["Taux de conversion", `${rate}%`],
      ["Tâches en retard", late],
      [
        "Projets actifs",
        db.projects.filter(
          (p) => p.status === "En cours"
        ).length,
      ],
    ];

    for (const [label, value] of metrics) {
      const metric = el("div", "metric");

      metric.append(
        el("p", "", label),
        el("strong", "", value)
      );

      grid.append(metric);
    }

    const panel = el("article", "panel");
    const list = el("ul", "insight-list");

    list.append(
      el(
        "li",
        "",
        late
          ? `${late} tâche(s) en retard à traiter.`
          : "Aucune tâche en retard."
      ),
      el(
        "li",
        "",
        `${db.opportunities.filter(
          (o) => o.stage === "Proposition"
        ).length} proposition(s) à relancer.`
      ),
      el(
        "li",
        "",
        `${won.length} opportunité(s) gagnée(s) dans le pipeline.`
      )
    );

    panel.append(
      el("p", "label", "LECTURE RAPIDE"),
      el("h3", "", "Priorités d’action"),
      list
    );

    insights.replaceChildren(
      head,
      grid,
      panel
    );
  }

  // ==================================================
  // RAPPELS DES TACHES
  // ==================================================

  function reminder() {
    const late = db.tasks.filter(
      (t) => !t.done && t.date < enhancementToday
    ).length;

    document.getElementById("reminderBar")?.remove();

    if (!late) return;

    const bar = el("div", "reminder-bar");

    bar.id = "reminderBar";

    const button = el(
      "button",
      "",
      "Voir les tâches"
    );

    button.dataset.view = "tasks";

    bar.append(
      el("strong", "", "Relance nécessaire :"),
      ` ${late} tâche(s) en retard. `,
      button
    );

    topbar.after(bar);
  }

  // ==================================================
  // PROTECTION DES CELLULES CSV
  // ==================================================

  function csvCell(value) {
    let text = String(value ?? "");

    // Neutralisation des formules de tableur

    if (
      typeof value !== "number" &&
      (
        /^[\s\uFEFF]*[=+\-@＝＋－＠]/u.test(text) ||
        /^[\t\r\n]/.test(text)
      )
    ) {
      text = "'" + text;
    }

    return `"${text.replaceAll('"', '""')}"`;
  }

  // ==================================================
  // EXPORT CSV
  // ==================================================

  function exportCsv() {
    const rows = [
      ["Type", "Nom", "Entreprise", "Montant", "Statut"],

      ...db.contacts.map((c) => [
        "Contact",
        c.name,
        c.company,
        "",
        "",
      ]),

      ...db.opportunities.map((o) => [
        "Opportunité",
        o.title,
        o.company,
        o.amount,
        o.stage,
      ]),

      ...db.projects.map((p) => [
        "Projet",
        p.name,
        "",
        "",
        p.status,
      ]),
    ];

    const blob = new Blob(
      [
        "\uFEFF",
        rows
          .map((r) => r.map(csvCell).join(";"))
          .join("\r\n"),
      ],
      {
        type: "text/csv;charset=utf-8",
      }
    );

    const url = URL.createObjectURL(blob);
    const a = el("a");

    a.href = url;
    a.download = "claircrm-export.csv";

    document.body.append(a);

    a.click();
    a.remove();

    setTimeout(
      () => URL.revokeObjectURL(url),
      1000
    );
  }

  // ==================================================
  // GENERATION SECURISEE DU DOCUMENT IMPRIMABLE
  // ==================================================

  function pdf() {
    const w = window.open("", "_blank");

    if (!w) {
      alert(
        "Autorise les fenêtres pop-up pour générer le document."
      );

      return;
    }

    w.opener = null;

    const doc = w.document;

    doc.title = "Document commercial";
    doc.documentElement.lang = "fr";

    const style = el(
      "style",
      "",
      "body{font:16px Arial;padding:45px;color:#172539}" +
      "h1{color:#157a67}" +
      "table{width:100%;border-collapse:collapse;margin-top:25px}" +
      "td,th{border-bottom:1px solid #ddd;padding:12px;text-align:left}" +
      ".total{font-size:22px;font-weight:bold;text-align:right;margin-top:25px}",
      doc
    );

    doc.head.append(style);

    const table = el("table", "", null, doc);
    const thead = el("thead", "", null, doc);
    const header = el("tr", "", null, doc);

    for (const label of [
      "Objet",
      "Client",
      "Montant HT",
    ]) {
      header.append(
        el("th", "", label, doc)
      );
    }

    thead.append(header);

    const tbody = el("tbody", "", null, doc);

    for (const o of db.opportunities) {
      const row = el("tr", "", null, doc);

      for (const value of [
        o.title,
        o.company,
        currency(o.amount),
      ]) {
        row.append(
          el("td", "", value ?? "", doc)
        );
      }

      tbody.append(row);
    }

    table.append(thead, tbody);

    const total = db.opportunities.reduce(
      (s, o) => s + Number(o.amount),
      0
    );

    doc.body.replaceChildren(
      el(
        "h1",
        "",
        "ClairCRM - Document commercial",
        doc
      ),
      el(
        "p",
        "",
        `Date : ${enhancementToday}`,
        doc
      ),
      table,
      el(
        "p",
        "total",
        `Total : ${currency(total)}`,
        doc
      ),
      el(
        "p",
        "",
        "Document généré depuis ClairCRM.",
        doc
      )
    );

    w.focus();
    w.print();
  }

  // ==================================================
  // NOTES COMMERCIALES
  // ==================================================

  function note(contact) {
    const text = prompt(
      "Note ou compte-rendu à ajouter :"
    );

    if (
      !text ||
      !db.contacts.some(
        (c) => String(c.id) === String(contact)
      )
    ) {
      return;
    }

    activities.push({
      id: Date.now(),
      contact: Number(contact),
      type: "Note",
      text,
      date: enhancementToday,
    });

    saveActivities();

    drawClients();
    applySearch();
  }

  // ==================================================
  // GESTION DES EVENEMENTS
  // ==================================================

  document.addEventListener("click", (e) => {
    const move = e.target.closest(".move-deal");

    if (move) {
      const opportunity = db.opportunities.find(
        (o) => String(o.id) === move.dataset.id
      );

      const index = opportunity
        ? stages.indexOf(opportunity.stage)
        : -1;

      if (
        opportunity &&
        index >= 0 &&
        index < stages.length - 1 &&
        move.dataset.stage === stages[index + 1]
      ) {
        opportunity.stage = stages[index + 1];

        save();
        render();
      }
    }

    const noteButton = e.target.closest(
      ".add-activity"
    );

    if (noteButton) {
      note(noteButton.dataset.contact);
    }

    if (e.target.id === "exportData") {
      exportCsv();
    }

    if (e.target.closest("#createPdf")) {
      pdf();
    }
  });

  // ==================================================
  // RECHERCHE GLOBALE
  // ==================================================

  const search = el("input");

  search.id = "globalSearch";
  search.type = "search";
  search.placeholder = "Rechercher partout…";

  search.setAttribute(
    "aria-label",
    "Recherche globale"
  );

  topbar.prepend(search);

  function applySearch() {
    const q = search.value.toLowerCase();

    document
      .querySelectorAll(
        ".client-card,.deal-card,.task-item,.billing-row"
      )
      .forEach((node) => {
        node.classList.toggle(
          "search-hidden",
          Boolean(q) &&
          !node.textContent.toLowerCase().includes(q)
        );
      });
  }

  search.addEventListener("input", applySearch);

  // ==================================================
  // BOUTON DE GENERATION PDF
  // ==================================================

  function ensurePdfButton() {
    const head = document.querySelector(
      "#billing .section-head"
    );

    if (
      head &&
      !document.getElementById("createPdf")
    ) {
      const b = el(
        "button",
        "secondary",
        "Générer PDF"
      );

      b.id = "createPdf";
      b.type = "button";

      head.append(b);
    }
  }

  const observer = new MutationObserver(
    ensurePdfButton
  );

  observer.observe(document.body, {
    childList: true,
    subtree: true,
  });

  ensurePdfButton();

  // ==================================================
  // ACTUALISATION DES VUES COMPLEMENTAIRES
  // ==================================================

  const originalRender = window.render;

  if (typeof originalRender === "function") {
    window.render = () => {
      originalRender();

      drawClients();
      drawKanban();
      drawInsights();
      reminder();
      applySearch();
    };
  }

  // ==================================================
  // INITIALISATION
  // ==================================================

  drawClients();
  drawKanban();
  drawInsights();
  reminder();
})();