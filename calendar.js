(() => {
  // ==================================================
  // INITIALISATION DU CALENDRIER
  // ==================================================

  let month = new Date();

  month.setDate(1);
  month.setHours(12, 0, 0, 0);

  const root = document.querySelector("main");
  const sidebar = document.querySelector(".sidebar nav");
  const tasksSection = document.getElementById("tasks");

  if (!root || !sidebar) {
    console.error(
      "ClairCRM : structure HTML du calendrier incomplète."
    );

    return;
  }

  const section = document.createElement("section");
  const nav = document.createElement("a");

  const fmt = new Intl.DateTimeFormat("fr-FR", {
    month: "long",
    year: "numeric",
  });

  const days = [
    "Lun",
    "Mar",
    "Mer",
    "Jeu",
    "Ven",
    "Sam",
    "Dim",
  ];

  // ==================================================
  // OUTILS DE CREATION SECURISEE DU DOM
  // ==================================================

  function el(tag, className = "", text = null) {
    const node = document.createElement(tag);

    if (className) {
      node.className = className;
    }

    if (text !== null) {
      node.textContent = String(text);
    }

    return node;
  }

  function button(className, text) {
    const node = el("button", className, text);

    node.type = "button";

    return node;
  }

  // ==================================================
  // FORMATAGE DES DATES LOCALES
  // ==================================================

  function iso(d) {
    const year = d.getFullYear();

    const monthValue = String(
      d.getMonth() + 1
    ).padStart(2, "0");

    const day = String(
      d.getDate()
    ).padStart(2, "0");

    return `${year}-${monthValue}-${day}`;
  }

  function isValidDate(value) {
    if (
      typeof value !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {
      return false;
    }

    const parsed = new Date(
      `${value}T12:00:00`
    );

    return (
      !Number.isNaN(parsed.getTime()) &&
      iso(parsed) === value
    );
  }

  // ==================================================
  // IDENTIFICATION DES RENDEZ-VOUS
  // ==================================================

  function isAppointment(task) {
    return (
      task.kind === "appointment" ||
      task.type === "Rendez-vous"
    );
  }

  // ==================================================
  // CREATION DE LA VUE ET DE LA NAVIGATION
  // ==================================================

  section.id = "calendar";
  section.className = "view";

  root.insertBefore(
    section,
    tasksSection?.parentNode === root
      ? tasksSection
      : null
  );

  nav.className = "nav-link";
  nav.dataset.view = "calendar";

  nav.append(
    document.createTextNode("▣ "),
    el("span", "", "Calendrier")
  );

  sidebar.append(nav);

  // ==================================================
  // EN-TETE DU CALENDRIER
  // ==================================================

  function createHeader() {
    const head = el("div", "section-head");
    const title = el("div");

    title.append(
      el("p", "label", "PLANIFICATION"),
      el("h2", "", "Calendrier")
    );

    const actions = el(
      "div",
      "calendar-actions"
    );

    // Mois précédent

    const previous = button(
      "secondary",
      "←"
    );

    previous.dataset.calNav = "-1";

    previous.setAttribute(
      "aria-label",
      "Mois précédent"
    );

    previous.title = "Mois précédent";

    // Mois suivant

    const next = button(
      "secondary",
      "→"
    );

    next.dataset.calNav = "1";

    next.setAttribute(
      "aria-label",
      "Mois suivant"
    );

    next.title = "Mois suivant";

    // Mois actuellement affiché

    const currentMonth = el(
      "strong",
      "",
      fmt.format(month)
    );

    currentMonth.setAttribute(
      "aria-live",
      "polite"
    );

    // Ajout d'un rendez-vous

    const appointment = button(
      "primary",
      "+ Rendez-vous"
    );

    appointment.dataset.calAdd = "appointment";

    // Ajout d'une tâche

    const task = button(
      "secondary",
      "+ Tâche"
    );

    task.dataset.calAdd = "task";

    actions.append(
      previous,
      currentMonth,
      next,
      appointment,
      task
    );

    head.append(title, actions);

    return head;
  }

  // ==================================================
  // JOURS DE LA SEMAINE
  // ==================================================

  function createWeekdays() {
    const weekdays = el(
      "div",
      "calendar-weekdays"
    );

    days.forEach((day) => {
      weekdays.append(
        el("span", "", day)
      );
    });

    return weekdays;
  }

  // ==================================================
  // CREATION SECURISEE DES EVENEMENTS
  // ==================================================

  function createEvent(task) {
    const appointment = isAppointment(task);

    const event = button(
      appointment
        ? "calendar-event appointment"
        : "calendar-event",
      ""
    );

    event.dataset.calEdit = String(task.id);

    const time = String(task.time || "—");
    const title = String(task.title ?? "");

    const timeElement = el(
      "span",
      "",
      time
    );

    const titleElement = document.createTextNode(
      title
    );

    event.append(
      timeElement,
      titleElement
    );

    event.setAttribute(
      "aria-label",
      `${appointment ? "Rendez-vous" : "Tâche"} : ${title}, ${time}`
    );

    return event;
  }

  // ==================================================
  // CONSTRUCTION DE LA GRILLE MENSUELLE
  // ==================================================

  function createMonthGrid() {
    const grid = el("div", "month-grid");

    const start = new Date(month);

    start.setDate(
      1 - ((start.getDay() + 6) % 7)
    );

    // Six semaines de sept jours

    for (let i = 0; i < 42; i++) {
      const d = new Date(start);

      d.setDate(start.getDate() + i);

      const value = iso(d);

      const outside =
        d.getMonth() !== month.getMonth();

      const day = el(
        "div",
        outside
          ? "calendar-day outside"
          : "calendar-day"
      );

      // Bouton représentant le jour

      const dateButton = button(
        "calendar-date",
        d.getDate()
      );

      dateButton.dataset.calDate = value;

      const fullDate = new Intl.DateTimeFormat(
        "fr-FR",
        {
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
        }
      ).format(d);

      dateButton.setAttribute(
        "aria-label",
        `Ajouter une tâche le ${fullDate}`
      );

      dateButton.title = fullDate;

      day.append(dateButton);

      // Recherche et classement des événements

      const events = db.tasks
        .filter((task) => task.date === value)
        .sort((a, b) =>
          String(a.time || "").localeCompare(
            String(b.time || "")
          )
        );

      events.forEach((task) => {
        day.append(createEvent(task));
      });

      grid.append(day);
    }

    return grid;
  }

  // ==================================================
  // AFFICHAGE GENERAL DU CALENDRIER
  // ==================================================

  function draw() {
    section.replaceChildren(
      createHeader(),
      createWeekdays(),
      createMonthGrid()
    );
  }

  // ==================================================
  // GESTION SECURISEE DES EVENEMENTS
  // ==================================================

  section.addEventListener("click", (e) => {
    if (!(e.target instanceof Element)) {
      return;
    }

    // Navigation entre les mois

    const move = e.target.closest(
      "[data-cal-nav]"
    );

    if (move) {
      const direction = Number(
        move.dataset.calNav
      );

      if (
        direction !== -1 &&
        direction !== 1
      ) {
        return;
      }

      month.setMonth(
        month.getMonth() + direction
      );

      draw();

      section
        .querySelector(
          `[data-cal-nav="${direction}"]`
        )
        ?.focus();

      return;
    }

    // Ajout d'une tâche ou d'un rendez-vous

    const add = e.target.closest(
      "[data-cal-add]"
    );

    if (add) {
      const type = add.dataset.calAdd;

      if (
        type === "task" ||
        type === "appointment"
      ) {
        dialog(type);
      }

      return;
    }

    // Ajout d'une tâche à une date précise

    const dateButton = e.target.closest(
      "[data-cal-date]"
    );

    if (dateButton) {
      const value = dateButton.dataset.calDate;

      if (isValidDate(value)) {
        dialog("task", null, value);
      }

      return;
    }

    // Modification d'un événement existant

    const edit = e.target.closest(
      "[data-cal-edit]"
    );

    if (edit) {
      const task = db.tasks.find(
        (t) =>
          String(t.id) ===
          edit.dataset.calEdit
      );

      if (!task) {
        console.warn(
          "ClairCRM : événement introuvable."
        );

        return;
      }

      const type = isAppointment(task)
        ? "appointment"
        : "task";

      dialog(type, task);
    }
  });

  // ==================================================
  // SYNCHRONISATION AVEC CLAIRCRM
  // ==================================================

  document.addEventListener(
    "claircrm:updated",
    draw
  );

  // ==================================================
  // PREMIER AFFICHAGE
  // ==================================================

  draw();
})();