const { timingSafeEqual } = require("node:crypto");
const { ValidationError } = require("./contacts.cjs");

// ==================================================
// CONFIGURATION
// ==================================================

const MAX_BODY_BYTES = 16 * 1024;

// ==================================================
// ERREURS HTTP
// ==================================================

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// ==================================================
// LECTURE SECURISEE DU JSON
// ==================================================

function readJson(req) {
  const type =
    req.headers["content-type"] ?? "";

  const encoding =
    req.headers["content-encoding"];

  if (
    !/^application\/json(?:\s*;\s*charset\s*=\s*(?:utf-8|"utf-8"))?$/i.test(type) ||
    (
      encoding !== undefined &&
      encoding.toLowerCase() !== "identity"
    )
  ) {
    throw new HttpError(
      415,
      "Envoyer du JSON UTF-8 non compressé."
    );
  }

  return new Promise((resolve, reject) => {
    let size = 0;
    let exceeded = false;

    const chunks = [];

    req.on("data", chunk => {
      if (exceeded) return;

      size += chunk.length;

      if (size > MAX_BODY_BYTES) {
        exceeded = true;
        chunks.length = 0;

        reject(
          new HttpError(
            413,
            "Requête trop volumineuse."
          )
        );

        return;
      }

      chunks.push(chunk);
    });

    req.on("end", () => {
      if (exceeded) return;

      try {
        const text = new TextDecoder(
          "utf-8",
          { fatal: true }
        ).decode(
          Buffer.concat(chunks)
        );

        resolve(JSON.parse(text));
      } catch {
        reject(
          new HttpError(
            400,
            "JSON invalide."
          )
        );
      }
    });

    req.on("error", () =>
      reject(
        new HttpError(
          400,
          "Lecture impossible."
        )
      )
    );

    req.on("aborted", () =>
      reject(
        new HttpError(
          400,
          "Requête interrompue."
        )
      )
    );
  });
}

// ==================================================
// CONFIGURATION DE L'API CONTACTS
// ==================================================

function createContactsApi({
  contacts = null,
  token = null,
  isSessionAuthorized = () => false
} = {}) {
  if (
    (contacts === null) !== (token === null) ||
    (
      token !== null &&
      (
        typeof token !== "string" ||
        !/^[a-f0-9]{64}$/.test(token)
      )
    )
  ) {
    throw new Error(
      "Configuration de l'API contacts invalide."
    );
  }

  const secret = token === null
    ? null
    : Buffer.from(token, "ascii");

  // ==================================================
  // REPONSES JSON
  // ==================================================

  function json(res, status, payload) {
    if (
      res.destroyed ||
      res.writableEnded
    ) {
      return;
    }

    const headers = {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    };

    if (status !== 204) {
      headers["Content-Type"] =
        "application/json; charset=utf-8";
    }

    res.writeHead(status, headers);

    res.end(
      status === 204
        ? undefined
        : JSON.stringify(payload)
    );
  }

  // ==================================================
  // AUTHENTIFICATION
  // ==================================================

  function authorized(req) {
    const header =
      req.headers.authorization;

    if (header === undefined) {
  return isSessionAuthorized(req);
}

if (typeof header !== "string") {
  return false;
}

    const match =
      /^Bearer ([a-f0-9]{64})$/.exec(header);

    return Boolean(
      match &&
      secret &&
      timingSafeEqual(
        Buffer.from(match[1], "ascii"),
        secret
      )
    );
  }

  // ==================================================
  // GESTION DES ROUTES CONTACTS
  // ==================================================

  return async function handleContacts(req, res) {
    const url = req.url ?? "";

    if (
      url !== "/api/contacts" &&
      !url.startsWith("/api/contacts/") &&
      !url.startsWith("/api/contacts?")
    ) {
      return false;
    }

    // API désactivée sans jeton

    if (!secret) {
      json(res, 503, {
        error: "API contacts désactivée"
      });

      return true;
    }

    // Contrôle de l'origine et de l'hôte

    const expectedHost =
      "127.0.0.1:" + req.socket.localPort;

    const origin = req.headers.origin;

    if (
      req.headers.host !== expectedHost ||
      (
        origin !== undefined &&
        origin !== "http://" + expectedHost
      )
    ) {
      json(res, 403, {
        error: "Accès interdit"
      });

      return true;
    }

    // Contrôle du jeton

    if (!authorized(req)) {
      res.setHeader(
        "WWW-Authenticate",
        "Bearer"
      );

      json(res, 401, {
        error: "Authentification requise"
      });

      return true;
    }

    try {

      // ==================================================
      // ROUTES DE LA COLLECTION
      // ==================================================

      if (url === "/api/contacts") {

        // GET : liste des contacts

        if (req.method === "GET") {
          json(
            res,
            200,
            contacts.listContacts()
          );
        }

        // POST : création d'un contact

        else if (req.method === "POST") {
          const input = await readJson(req);

          if (res.destroyed) return true;

          const contact =
            contacts.createContact(input);

          res.setHeader(
            "Location",
            "/api/contacts/" + contact.id
          );

          json(res, 201, contact);
        }

        // Autres méthodes interdites

        else {
          res.setHeader(
            "Allow",
            "GET, POST"
          );

          json(res, 405, {
            error: "Méthode non autorisée"
          });
        }

        return true;
      }

      // ==================================================
      // VALIDATION DE L'IDENTIFIANT
      // ==================================================

      const match =
        /^\/api\/contacts\/([1-9]\d*)$/.exec(url);

      if (
        !match ||
        !Number.isSafeInteger(Number(match[1]))
      ) {
        json(res, 400, {
          error: "Identifiant invalide"
        });

        return true;
      }

      const id = Number(match[1]);

      // ==================================================
      // GET : LECTURE D'UN CONTACT
      // ==================================================

      if (req.method === "GET") {
        const contact =
          contacts.getContact(id);

        if (contact) {
          json(res, 200, contact);
        } else {
          json(res, 404, {
            error: "Contact introuvable"
          });
        }
      }

      // ==================================================
      // PATCH : MODIFICATION
      // ==================================================

      else if (req.method === "PATCH") {
        const input = await readJson(req);

        if (res.destroyed) return true;

        const contact =
          contacts.updateContact(id, input);

        if (contact) {
          json(res, 200, contact);
        } else {
          json(res, 404, {
            error: "Contact introuvable"
          });
        }
      }

      // ==================================================
      // DELETE : SUPPRESSION
      // ==================================================

      else if (req.method === "DELETE") {
        if (contacts.deleteContact(id)) {
          json(res, 204);
        } else {
          json(res, 404, {
            error: "Contact introuvable"
          });
        }
      }

      // Autres méthodes interdites

      else {
        res.setHeader(
          "Allow",
          "GET, PATCH, DELETE"
        );

        json(res, 405, {
          error: "Méthode non autorisée"
        });
      }

      return true;

    } catch (error) {

      if (error instanceof HttpError) {
        json(res, error.status, {
          error: error.message
        });
      }

      else if (error instanceof ValidationError) {
        json(res, 400, {
          error: error.message
        });
      }

      else {
        console.error(
          "Erreur interne de l'API contacts."
        );

        json(res, 500, {
          error: "Erreur interne du serveur"
        });
      }

      return true;
    }
  };
}

module.exports = {
  createContactsApi
};