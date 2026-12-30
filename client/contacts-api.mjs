// ==================================================
// CONFIGURATION
// ==================================================

const ROOT = "/api/contacts";

const HTTP_MESSAGES = {
  400: "Les données envoyées sont invalides.",
  401: "Authentification requise ou expirée.",
  403: "Accès interdit.",
  404: "Contact introuvable.",
  405: "Opération non autorisée.",
  413: "Les données envoyées sont trop volumineuses.",
  415: "Format de données non accepté.",
  503: "API contacts indisponible.",
};

// ==================================================
// GESTION DES ERREURS
// ==================================================

export class ApiError extends Error {
  constructor(message, status = 0) {
    super(message);

    this.name = "ApiError";
    this.status = status;
  }
}

// ==================================================
// VALIDATION DES IDENTIFIANTS
// ==================================================

function contactPath(id) {
  if (
    !Number.isSafeInteger(id) ||
    id < 1
  ) {
    throw new TypeError(
      "Identifiant invalide."
    );
  }

  return ROOT + "/" + id;
}

// ==================================================
// VALIDATION DES DONNEES ENVOYEES
// ==================================================

function checkInput(data) {
  if (
    !data ||
    typeof data !== "object" ||
    Array.isArray(data)
  ) {
    throw new TypeError(
      "Les données du contact doivent être un objet."
    );
  }
}

// ==================================================
// VALIDATION DES DONNEES RECUES
// ==================================================

function checkContact(data, expectedId) {
  if (
    !data ||
    typeof data !== "object" ||
    !Number.isSafeInteger(data.id) ||
    data.id < 1 ||
    (
      expectedId !== undefined &&
      data.id !== expectedId
    ) ||
    !["name", "company", "email", "phone"].every(
      field => typeof data[field] === "string"
    )
  ) {
    throw new ApiError(
      "Réponse contact invalide.",
      200
    );
  }

  const {
    id,
    name,
    company,
    email,
    phone
  } = data;

  return {
    id,
    name,
    company,
    email,
    phone
  };
}

// ==================================================
// CLIENT API
// ==================================================

export function createContactsClient({
  getToken,
  fetchImpl = globalThis.fetch,
} = {}) {

  if (
    typeof getToken !== "function" ||
    typeof fetchImpl !== "function"
  ) {
    throw new TypeError(
      "Configuration du client API invalide."
    );
  }

  // ==================================================
  // REQUETES HTTP
  // ==================================================

  async function request(
    method,
    url,
    expectedStatus,
    data
  ) {

    const token = getToken();

    if (
      typeof token !== "string" ||
      !/^[a-f0-9]{64}$/.test(token)
    ) {
      throw new ApiError(
        "Jeton d'accès absent ou invalide."
      );
    }

    const headers = {
      Accept: "application/json",
      Authorization: "Bearer " + token,
    };

    const options = {
      method,
      headers,
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    };

    if (data !== undefined) {
      headers["Content-Type"] =
        "application/json";

      options.body = JSON.stringify(data);
    }

    let response;

    try {
      response = await fetchImpl(
        url,
        options
      );
    } catch {
      throw new ApiError(
        "Impossible de communiquer avec le serveur."
      );
    }

    // Gestion des erreurs HTTP

    if (!response.ok) {
      throw new ApiError(
        HTTP_MESSAGES[response.status] ||
          "Erreur du serveur.",
        response.status
      );
    }

    if (response.status !== expectedStatus) {
      throw new ApiError(
        "Statut HTTP inattendu.",
        response.status
      );
    }

    // Réponse sans contenu

    if (response.status === 204) {
      return;
    }

    // Vérification du type de réponse

    const type =
      response.headers.get("content-type") ?? "";

    if (!/^application\/json(?:\s*;|$)/i.test(type)) {
      throw new ApiError(
        "Réponse JSON attendue.",
        response.status
      );
    }

    try {
      return await response.json();
    } catch {
      throw new ApiError(
        "Réponse JSON illisible.",
        response.status
      );
    }
  }

  // ==================================================
  // OPERATIONS CRUD
  // ==================================================

  return {

    // LECTURE DE TOUS LES CONTACTS

    async listContacts() {
      const result = await request(
        "GET",
        ROOT,
        200
      );

      if (!Array.isArray(result)) {
        throw new ApiError(
          "Liste de contacts invalide.",
          200
        );
      }

      return result.map(
        row => checkContact(row)
      );
    },

    // LECTURE D'UN CONTACT

    async getContact(id) {
      return checkContact(
        await request(
          "GET",
          contactPath(id),
          200
        ),
        id
      );
    },

    // CREATION

    async createContact(data) {
      checkInput(data);

      return checkContact(
        await request(
          "POST",
          ROOT,
          201,
          data
        )
      );
    },

    // MODIFICATION

    async updateContact(id, data) {
      checkInput(data);

      return checkContact(
        await request(
          "PATCH",
          contactPath(id),
          200,
          data
        ),
        id
      );
    },

    // SUPPRESSION

    async deleteContact(id) {
      await request(
        "DELETE",
        contactPath(id),
        204
      );
    },
  };
}