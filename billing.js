(() => {
  // ==================================================
  // CONFIGURATION
  // ==================================================

  const storageKey = "claircrm-billing-v1";
  const counterKey = "claircrm-billing-counters-v1";

  const maxFileSize = 2 * 1024 * 1024;

  const types = ["Devis", "Facture"];

  const statuses = [
    "À envoyer",
    "Accepté",
    "En attente",
    "Réglée",
    "Facturé",
  ];

  const allowedMimeTypes = [
    "application/pdf",
    "image/jpeg",
    "image/png",
    "image/gif",
    "image/webp",
    "text/csv",
  ];

  const acceptedFiles = ".pdf,.jpg,.jpeg,.png,.gif,.webp,.csv";

  // ==================================================
  // CREATION SECURISEE DU DOM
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
  // CHARGEMENT DES DONNEES
  // ==================================================

  let documents;
  let counters;

  try {
    documents = JSON.parse(
      localStorage.getItem(storageKey) ?? "[]"
    );

    counters = JSON.parse(
      localStorage.getItem(counterKey) ?? "{}"
    );

    if (
      !Array.isArray(documents) ||
      documents.some(
        (item) =>
          !item ||
          typeof item !== "object"
      ) ||
      !counters ||
      typeof counters !== "object" ||
      Array.isArray(counters)
    ) {
      throw new Error(
        "Structure de stockage incompatible."
      );
    }
  } catch (error) {
    console.error(
      "ClairCRM : chargement de la facturation impossible.",
      error
    );

    alert(
      "Impossible de charger les données de facturation. " +
      "Les données existantes ont été conservées."
    );

    return;
  }

  // ==================================================
  // SAUVEGARDE SECURISEE
  // ==================================================

  function save(nextDocuments = documents) {
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify(nextDocuments)
      );

      documents = nextDocuments;

      return true;
    } catch (error) {
      console.error(
        "ClairCRM : erreur de sauvegarde.",
        error
      );

      alert(
        "Enregistrement impossible. " +
        "Vérifie l'espace de stockage disponible."
      );

      return false;
    }
  }

  // ==================================================
  // FORMATAGE ET VALIDATION DES MONTANTS
  // ==================================================

  const money = (amount) =>
    new Intl.NumberFormat("fr-FR", {
      style: "currency",
      currency: "EUR",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number(amount));

  function validAmount(value) {
    if (
      String(value).trim() === "" ||
      !/^\d+(?:\.\d{1,2})?$/.test(String(value))
    ) {
      return false;
    }

    const amount = Number(value);

    return (
      Number.isFinite(amount) &&
      amount >= 0 &&
      Number.isSafeInteger(
        Math.round(amount * 100)
      )
    );
  }

  // ==================================================
  // NUMEROTATION DES DOCUMENTS
  // ==================================================

  function nextNumber(type) {
    if (!types.includes(type)) {
      throw new Error("Type de document invalide.");
    }

    const prefix = type === "Devis" ? "DEV" : "FAC";
    const year = new Date().getFullYear();

    const base = `${prefix}-${year}-`;

    const pattern = new RegExp(
      `^${base}(\\d+)$`
    );

    const existing = documents.reduce((max, item) => {
      const match = String(
        item.number ?? ""
      ).match(pattern);

      if (!match) return max;

      const number = Number(match[1]);

      if (!Number.isSafeInteger(number)) {
        throw new Error("Numéro existant invalide.");
      }

      return Math.max(max, number);
    }, 0);

    const previous = counters[base] ?? 0;

    if (
      !Number.isSafeInteger(previous) ||
      previous < 0
    ) {
      throw new Error("Compteur de facturation invalide.");
    }

    const next = Math.max(existing, previous) + 1;

    if (!Number.isSafeInteger(next)) {
      throw new Error("Limite de numérotation atteinte.");
    }

    const nextCounters = {
      ...counters,
      [base]: next,
    };

    localStorage.setItem(
      counterKey,
      JSON.stringify(nextCounters)
    );

    counters = nextCounters;

    return `${base}${String(next).padStart(3, "0")}`;
  }

  function nextId() {
    let id = Date.now();

    while (
      documents.some(
        (item) => String(item.id) === String(id)
      )
    ) {
      id++;
    }

    return id;
  }

  // ==================================================
  // VALIDATION DES FICHIERS
  // ==================================================

  function getMimeType(file) {
    const extension = file.name
      .split(".")
      .pop()
      .toLowerCase();

    const expected = {
      pdf: "application/pdf",
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      png: "image/png",
      gif: "image/gif",
      webp: "image/webp",
      csv: "text/csv",
    }[extension];

    if (!expected) {
      throw new Error(
        "Cette extension de fichier n'est pas autorisée."
      );
    }

    const actual = file.type.toLowerCase();

    const csvAlias =
      expected === "text/csv" &&
      [
        "text/plain",
        "application/vnd.ms-excel",
      ].includes(actual);

    if (
      actual &&
      actual !== "application/octet-stream" &&
      actual !== expected &&
      !csvAlias
    ) {
      throw new Error(
        "Le type du fichier ne correspond pas à son extension."
      );
    }

    return expected;
  }

  function validFile(file) {
    if (!(file instanceof File)) {
      throw new Error("Aucun fichier sélectionné.");
    }

    if (file.size === 0) {
      throw new Error("Le fichier est vide.");
    }

    if (file.size > maxFileSize) {
      throw new Error(
        "Le fichier dépasse la limite de 2 Mo."
      );
    }

    return getMimeType(file);
  }

  // ==================================================
  // LECTURE DES FICHIERS
  // ==================================================

  async function readAttachment(file) {
    const mime = validFile(file);

    const data = await new Promise(
      (resolve, reject) => {
        const reader = new FileReader();

        reader.onload = () => resolve(reader.result);

        reader.onerror = () =>
          reject(
            new Error("Impossible de lire le fichier.")
          );

        reader.onabort = () =>
          reject(
            new Error("Lecture du fichier annulée.")
          );

        reader.readAsDataURL(
          new Blob([file], { type: mime })
        );
      }
    );

    return {
      name: file.name,
      type: mime,
      data,
    };
  }

  // ==================================================
  // VALIDATION DES PIECES JOINTES EXISTANTES
  // ==================================================

  function decodeAttachment(attachment) {
    if (
      !attachment ||
      typeof attachment.data !== "string"
    ) {
      throw new Error("Pièce jointe invalide.");
    }

    const maxEncodedSize =
      Math.ceil(maxFileSize / 3) * 4 + 128;

    if (attachment.data.length > maxEncodedSize) {
      throw new Error("Pièce jointe trop volumineuse.");
    }

    const match = attachment.data.match(
      /^data:([^;,]+);base64,([A-Za-z0-9+/]+={0,2})$/i
    );

    if (!match) {
      throw new Error("Format de pièce jointe non autorisé.");
    }

    const mime = match[1].toLowerCase();

    if (!allowedMimeTypes.includes(mime)) {
      throw new Error(
        "Type de pièce jointe non autorisé."
      );
    }

    const binary = atob(match[2]);

    if (
      binary.length === 0 ||
      binary.length > maxFileSize
    ) {
      throw new Error("Taille de pièce jointe invalide.");
    }

    const bytes = Uint8Array.from(
      binary,
      (character) => character.charCodeAt(0)
    );

    return new Blob([bytes], { type: mime });
  }

  // ==================================================
  // TELECHARGEMENT DES PIECES JOINTES
  // ==================================================

  function downloadAttachment(item) {
    try {
      const blob = decodeAttachment(item.attachment);

      const url = URL.createObjectURL(blob);

      const link = el("a");

      link.href = url;

      link.download =
        String(
          item.attachment.name || "document"
        ).replace(/[\\/:*?"<>|\x00-\x1F]/g, "_");

      document.body.append(link);

      link.click();
      link.remove();

      setTimeout(
        () => URL.revokeObjectURL(url),
        1000
      );
    } catch (error) {
      console.error(error);

      alert(
        "Impossible de télécharger cette pièce jointe : " +
        error.message
      );
    }
  }

  // ==================================================
  // BOUTONS D'ACTION
  // ==================================================

  function actions(item) {
    const container = el(
      "div",
      "billing-actions"
    );

    const alreadyConverted =
      item.status === "Facturé" ||
      documents.some(
        (entry) =>
          entry.type === "Facture" &&
          String(entry.sourceQuoteId) === String(item.id)
      );

    if (
      item.type === "Devis" &&
      !alreadyConverted
    ) {
      const convert = button(
        "secondary bill-action",
        "Facturer"
      );

      convert.dataset.convert = String(item.id);

      container.append(convert);
    }

    if (
      item.type === "Facture" &&
      item.status !== "Réglée"
    ) {
      const paid = button(
        "secondary bill-action",
        "Marquer réglée"
      );

      paid.dataset.paid = String(item.id);

      container.append(paid);
    }

    const edit = button(
      "icon-button",
      "✎"
    );

    edit.title = "Modifier";

    edit.setAttribute(
      "aria-label",
      "Modifier le document"
    );

    edit.dataset.editDocument = String(item.id);

    const remove = button(
      "icon-button danger",
      "×"
    );

    remove.title = "Supprimer";

    remove.setAttribute(
      "aria-label",
      "Supprimer le document"
    );

    remove.dataset.deleteDocument = String(item.id);

    container.append(edit, remove);

    return container;
  }

  // ==================================================
  // AFFICHAGE SECURISE DES DOCUMENTS
  // ==================================================

  function rows(items) {
    const fragment = document.createDocumentFragment();

    if (!items.length) {
      fragment.append(
        el("div", "empty", "Aucun document.")
      );

      return fragment;
    }

    for (const item of items) {
      const row = el("div", "billing-row");

      const identity = el("div");

      identity.append(
        el(
          "strong",
          "",
          `${item.number ?? ""} · ${item.client ?? ""}`
        ),
        el("small", "", item.title ?? "")
      );

      if (item.attachment) {
        const link = button(
          "document-link",
          `📎 ${item.attachment.name ?? "Document"}`
        );

        link.dataset.downloadDocument = String(item.id);

        identity.append(link);
      }

      const details = el("div");

      details.append(
        el(
          "strong",
          "",
          money(item.amount)
        ),
        el(
          "small",
          "invoice-status",
          item.status ?? ""
        )
      );

      row.append(
        identity,
        details,
        actions(item)
      );

      fragment.append(row);
    }

    return fragment;
  }

  // ==================================================
  // CONSTRUCTION DES COMPOSANTS
  // ==================================================

  function heading(label, title, level = "h2") {
    const container = el("div");

    container.append(
      el("p", "label", label),
      el(level, "", title)
    );

    return container;
  }

  function metric(label, value) {
    const container = el("div", "metric");

    container.append(
      el("p", "", label),
      el("strong", "", value)
    );

    return container;
  }

  function panel(label, title, items) {
    const container = el("article", "panel");

    const head = el("div", "panel-head");

    head.append(
      heading(label, title, "h3")
    );

    container.append(
      head,
      rows(items)
    );

    return container;
  }

  // ==================================================
  // AFFICHAGE GENERAL DE LA FACTURATION
  // ==================================================

  function render() {
    const quotes = documents.filter(
      (item) => item.type === "Devis"
    );

    const invoices = documents.filter(
      (item) => item.type === "Facture"
    );

    const due = invoices
      .filter(
        (item) => item.status === "En attente"
      )
      .reduce(
        (sum, item) =>
          sum + Math.round(Number(item.amount) * 100),
        0
      ) / 100;

    const paidCount = invoices.filter(
      (item) => item.status === "Réglée"
    ).length;

    // En-tête

    const head = el("div", "section-head");

    const createActions = el(
      "div",
      "billing-create-actions"
    );

    const newInvoice = button(
      "secondary",
      "+ Nouvelle facture"
    );

    newInvoice.dataset.newDocument = "Facture";

    const newQuote = button(
      "primary",
      "+ Nouveau devis"
    );

    newQuote.dataset.newDocument = "Devis";

    createActions.append(
      newInvoice,
      newQuote
    );

    head.append(
      heading(
        "GESTION FINANCIÈRE",
        "Facturation"
      ),
      createActions
    );

    // Import

    const importSection = el(
      "section",
      "document-import panel"
    );

    const importContent = heading(
      "IMPORTER UN DOCUMENT",
      "Ajoutez une facture ou un devis existant",
      "h3"
    );

    importContent.append(
      el(
        "p",
        "",
        "PDF, image ou CSV — fichier conservé dans ce navigateur."
      )
    );

    const importButton = button(
      "primary",
      "Importer un document"
    );

    importButton.dataset.importFile = "";

    importSection.append(
      importContent,
      importButton
    );

    // Indicateurs

    const metrics = el(
      "div",
      "billing-metrics"
    );

    metrics.append(
      metric("Devis en cours", quotes.length),
      metric("À encaisser", money(due)),
      metric("Factures réglées", paidCount)
    );

    // Listes des documents

    const grid = el("div", "billing-grid");

    grid.append(
      panel(
        "DEVIS",
        "Propositions commerciales",
        quotes
      ),
      panel(
        "FACTURES",
        "Suivi des règlements",
        invoices
      )
    );

    billing.replaceChildren(
      head,
      importSection,
      metrics,
      grid
    );

    // Conservation du filtre de recherche globale

    const searchValue = document
      .getElementById("globalSearch")
      ?.value.toLowerCase();

    if (searchValue) {
      billing
        .querySelectorAll(".billing-row")
        .forEach((row) => {
          row.classList.toggle(
            "search-hidden",
            !row.textContent
              .toLowerCase()
              .includes(searchValue)
          );
        });
    }
  }

  // ==================================================
  // OUTILS DE CONSTRUCTION DES FORMULAIRES
  // ==================================================

  function inputField(
    name,
    label,
    value = "",
    type = "text",
    required = false
  ) {
    const wrapper = el("label", "", label);

    const input = el("input");

    input.name = name;
    input.type = type;
    input.value = String(value ?? "");
    input.required = required;

    wrapper.append(input);

    return { wrapper, input };
  }

  function selectField(
    name,
    label,
    options,
    selected
  ) {
    const wrapper = el("label", "", label);

    const select = el("select");

    select.name = name;

    for (const value of options) {
      const option = el(
        "option",
        "",
        value
      );

      option.value = value;
      option.selected = value === selected;

      select.append(option);
    }

    wrapper.append(select);

    return { wrapper, select };
  }

  // ==================================================
  // FORMULAIRE DE CREATION ET MODIFICATION
  // ==================================================

  function openForm(
    item = null,
    importedFile = null,
    documentType = "Devis"
  ) {
    const type = item?.type || documentType;

    if (!types.includes(type)) return;

    const modal = el("dialog");
    const form = el("form");

    const head = el("div", "dialog-head");

    const title = el(
      "h2",
      "",
      item
        ? "Modifier"
        : importedFile
          ? "Importer un document"
          : "Nouveau document"
    );

    const close = button("close", "×");

    close.setAttribute(
      "aria-label",
      "Fermer le formulaire"
    );

    close.onclick = () => modal.close();

    head.append(title, close);

    const fields = el("div", "form-fields");

    // Type de document

    const typeField = selectField(
      "type",
      "Type",
      types,
      type
    );

    // Le type d'un document numéroté reste fixe

    if (item) {
      typeField.select.disabled = true;
    }

    fields.append(typeField.wrapper);

    // Fichier déjà sélectionné

    if (importedFile) {
      const fileInfo = el("div");

      fileInfo.append(
        el("strong", "", "Fichier sélectionné"),
        el("p", "", importedFile.name)
      );

      fields.append(fileInfo);
    }

    // Informations commerciales

    const client = inputField(
      "client",
      "Client",
      item?.client,
      "text",
      true
    );

    const subject = inputField(
      "title",
      "Objet",
      item?.title ??
        importedFile?.name.replace(/\.[^.]+$/, "") ??
        "",
      "text",
      true
    );

    const amount = inputField(
      "amount",
      "Montant HT (€)",
      item?.amount,
      "number",
      true
    );

    amount.input.min = "0";
    amount.input.step = "0.01";

    const status = selectField(
      "status",
      "Statut",
      statuses.filter(
        (value) =>
          value !== "Facturé" ||
          item?.status === "Facturé"
      ),
      item?.status ||
        (type === "Facture"
          ? "En attente"
          : "À envoyer")
    );

    if (item?.status === "Facturé") {
      status.select.disabled = true;
    }

    fields.append(
      client.wrapper,
      subject.wrapper,
      amount.wrapper,
      status.wrapper
    );

    form.append(head, fields);

    if (importedFile) {
      form.append(
        el(
          "p",
          "import-notice",
          "Taille maximale : 2 Mo. Le fichier est stocké uniquement dans ce navigateur."
        )
      );
    }

    // Boutons du formulaire

    const formActions = el(
      "div",
      "form-actions"
    );

    const cancel = button(
      "secondary",
      "Annuler"
    );

    cancel.onclick = () => modal.close();

    const submit = el(
      "button",
      "primary",
      item
        ? "Enregistrer"
        : importedFile
          ? "Importer"
          : "Créer"
    );

    submit.type = "submit";

    formActions.append(cancel, submit);

    form.append(formActions);

    modal.append(form);

    document.body.append(modal);

    modal.addEventListener(
      "close",
      () => modal.remove()
    );

    // ==================================================
    // VALIDATION ET ENREGISTREMENT
    // ==================================================

    let submitting = false;

    form.addEventListener(
      "submit",
      async (event) => {
        event.preventDefault();

        if (submitting) return;

        if (!form.reportValidity()) return;

        const selectedType =
          item?.type || typeField.select.value;

        const selectedStatus =
          item?.status === "Facturé"
            ? "Facturé"
            : status.select.value;

        if (
          !types.includes(selectedType) ||
          !statuses.includes(selectedStatus)
        ) {
          alert("Type ou statut invalide.");
          return;
        }

        const clientName = client.input.value.trim();
        const titleValue = subject.input.value.trim();

        if (!clientName || !titleValue) {
          alert("Le client et l'objet sont obligatoires.");
          return;
        }

        if (!validAmount(amount.input.value)) {
          alert("Le montant saisi est invalide.");
          return;
        }

        submitting = true;
        submit.disabled = true;

        try {
          let attachment = item?.attachment;

          if (importedFile) {
            attachment = await readAttachment(importedFile);
          }

          if (!modal.open) return;

          const payload = {
            type: selectedType,
            client: clientName,
            title: titleValue,
            amount: Number(amount.input.value),
            status: selectedStatus,
            attachment,
          };

          let nextDocuments;

          if (item) {
            nextDocuments = documents.map(
              (entry) =>
                String(entry.id) === String(item.id)
                  ? { ...entry, ...payload }
                  : entry
            );
          } else {
            nextDocuments = [
              ...documents,
              {
                id: nextId(),
                number: nextNumber(payload.type),
                ...payload,
              },
            ];
          }

          if (!save(nextDocuments)) return;

          modal.close();

          render();
        } catch (error) {
          console.error(error);

          alert(
            "Impossible d'enregistrer le document : " +
            error.message
          );
        } finally {
          submitting = false;
          submit.disabled = false;
        }
      }
    );

    modal.showModal();
  }

  // ==================================================
  // SELECTION D'UN FICHIER A IMPORTER
  // ==================================================

  function openImportPicker() {
    const input = el("input");

    input.type = "file";
    input.accept = acceptedFiles;

    input.addEventListener(
      "change",
      () => {
        const file = input.files[0];

        if (!file) return;

        try {
          validFile(file);

          openForm(null, file);
        } catch (error) {
          alert(error.message);
        }
      }
    );

    input.click();
  }

  // ==================================================
  // RECHERCHE D'UN DOCUMENT
  // ==================================================

  function findDocument(id) {
    return documents.find(
      (item) => String(item.id) === String(id)
    );
  }

  // ==================================================
  // CONVERSION D'UN DEVIS EN FACTURE
  // ==================================================

  function convertQuote(quote) {
    if (!quote || quote.type !== "Devis") return;

    const alreadyConverted =
      quote.status === "Facturé" ||
      documents.some(
        (item) =>
          item.type === "Facture" &&
          String(item.sourceQuoteId) === String(quote.id)
      );

    if (alreadyConverted) {
      alert("Ce devis a déjà été facturé.");
      return;
    }

    if (
      !confirm(
        `Créer une facture à partir du devis ${quote.number} ?`
      )
    ) {
      return;
    }

    try {
      const {
        attachment,
        ...quoteData
      } = quote;

      const invoice = {
        ...quoteData,
        id: nextId(),
        type: "Facture",
        number: nextNumber("Facture"),
        status: "En attente",
        sourceQuoteId: quote.id,
      };

      const nextDocuments = [
        ...documents.map(
          (item) =>
            String(item.id) === String(quote.id)
              ? { ...item, status: "Facturé" }
              : item
        ),
        invoice,
      ];

      if (save(nextDocuments)) {
        render();
      }
    } catch (error) {
      console.error(error);

      alert(
        "Impossible de convertir ce devis : " +
        error.message
      );
    }
  }

  // ==================================================
  // INITIALISATION DE LA VUE
  // ==================================================

  const root = document.querySelector("main");
  const tasksSection = document.getElementById("tasks");

  if (!root) {
    console.error(
      "ClairCRM : zone principale introuvable."
    );

    return;
  }

  const billing = el("section", "view");

  billing.id = "billing";

  root.insertBefore(
    billing,
    tasksSection?.parentNode === root
      ? tasksSection
      : null
  );

  // ==================================================
  // GESTION SECURISEE DES EVENEMENTS
  // ==================================================

  billing.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) {
      return;
    }

    // Création

    const create = event.target.closest(
      "[data-new-document]"
    );

    if (create) {
      const type = create.dataset.newDocument;

      if (types.includes(type)) {
        openForm(null, null, type);
      }

      return;
    }

    // Import

    if (
      event.target.closest("[data-import-file]")
    ) {
      openImportPicker();

      return;
    }

    // Téléchargement

    const download = event.target.closest(
      "[data-download-document]"
    );

    if (download) {
      const item = findDocument(
        download.dataset.downloadDocument
      );

      if (item) {
        downloadAttachment(item);
      }

      return;
    }

    // Modification

    const edit = event.target.closest(
      "[data-edit-document]"
    );

    if (edit) {
      const item = findDocument(
        edit.dataset.editDocument
      );

      if (item) {
        openForm(item);
      }

      return;
    }

    // Suppression

    const remove = event.target.closest(
      "[data-delete-document]"
    );

    if (remove) {
      const item = findDocument(
        remove.dataset.deleteDocument
      );

      if (
        item &&
        confirm(
          `Supprimer définitivement ${item.number} ?`
        )
      ) {
        const nextDocuments = documents.filter(
          (entry) =>
            String(entry.id) !== String(item.id)
        );

        if (save(nextDocuments)) {
          render();
        }
      }

      return;
    }

    // Conversion

    const convert = event.target.closest(
      "[data-convert]"
    );

    if (convert) {
      convertQuote(
        findDocument(convert.dataset.convert)
      );

      return;
    }

    // Règlement d'une facture

    const paid = event.target.closest(
      "[data-paid]"
    );

    if (paid) {
      const invoice = findDocument(
        paid.dataset.paid
      );

      if (
        invoice &&
        invoice.type === "Facture" &&
        invoice.status !== "Réglée"
      ) {
        const nextDocuments = documents.map(
          (item) =>
            String(item.id) === String(invoice.id)
              ? { ...item, status: "Réglée" }
              : item
        );

        if (save(nextDocuments)) {
          render();
        }
      }
    }
  });

  // ==================================================
  // PREMIER AFFICHAGE
  // ==================================================

  render();
})();