const { timingSafeEqual } = require("node:crypto");

// ==================================================
// CONFIGURATION DE L'API
// ==================================================

function createContactsApi({
  contacts = null,
  token = null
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
    res.writeHead(status, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });

    res.end(JSON.stringify(payload));
  }

  // ==================================================
  // AUTHENTIFICATION
  // ==================================================

  function authorized(req) {
    const header = req.headers.authorization;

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

  return function handleContacts(req, res) {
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

    // Contrôle de l'hôte et de l'origine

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

    // Seule la lecture est autorisée

    if (req.method !== "GET") {
      res.setHeader("Allow", "GET");

      json(res, 405, {
        error: "Méthode non autorisée"
      });

      return true;
    }

    try {

      // GET /api/contacts

      if (url === "/api/contacts") {
        json(
          res,
          200,
          contacts.listContacts()
        );

        return true;
      }

      // GET /api/contacts/:id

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

      const contact = contacts.getContact(
        Number(match[1])
      );

      if (!contact) {
        json(res, 404, {
          error: "Contact introuvable"
        });

        return true;
      }

      json(res, 200, contact);

      return true;

    } catch (error) {
      console.error(
        "Erreur interne de l'API contacts."
      );

      json(res, 500, {
        error: "Erreur interne du serveur"
      });

      return true;
    }
  };
}

module.exports = {
  createContactsApi
};