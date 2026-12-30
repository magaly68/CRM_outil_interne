const {
  randomBytes,
  timingSafeEqual
} = require("node:crypto");

// ==================================================
// CONFIGURATION
// ==================================================

const COOKIE_NAME = "claircrm_session";

const SESSION_SECONDS = 30 * 60;

// ==================================================
// GESTIONNAIRE DE SESSION
// ==================================================

function createSessionManager({
  token = null,
  now = Date.now
} = {}) {

  if (
    token !== null &&
    (
      typeof token !== "string" ||
      !/^[a-f0-9]{64}$/.test(token)
    )
  ) {
    throw new Error(
      "Configuration de session invalide."
    );
  }

  const secret = token === null
    ? null
    : Buffer.from(token, "ascii");

  let sessionId = null;
  let expiresAt = 0;

  // ==================================================
  // REPONSES HTTP
  // ==================================================

  function json(res, status, payload) {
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
  // CONTROLE DE L'ORIGINE
  // ==================================================

  function expectedHost(req) {
    return "127.0.0.1:" + req.socket.localPort;
  }

  function sameOrigin(req) {
    return (
      req.headers.host === expectedHost(req) &&
      req.headers.origin ===
        "http://" + expectedHost(req)
    );
  }

  // ==================================================
  // VALIDATION DU JETON
  // ==================================================

  function validBearer(req) {
    const header = req.headers.authorization;

    if (
      typeof header !== "string" ||
      !secret
    ) {
      return false;
    }

    const match =
      /^Bearer ([a-f0-9]{64})$/.exec(header);

    return Boolean(
      match &&
      timingSafeEqual(
        Buffer.from(match[1], "ascii"),
        secret
      )
    );
  }

  // ==================================================
  // LECTURE DU COOKIE
  // ==================================================

  function readCookie(req) {
    const header = req.headers.cookie;

    if (typeof header !== "string") {
      return null;
    }

    const entries = header
      .split(";")
      .map(value => value.trim())
      .filter(value =>
        value.startsWith(COOKIE_NAME + "=")
      );

    if (entries.length !== 1) {
      return null;
    }

    const value = entries[0].slice(
      COOKIE_NAME.length + 1
    );

    return /^[a-f0-9]{64}$/.test(value)
      ? value
      : null;
  }

  // ==================================================
  // VALIDATION DE LA SESSION
  // ==================================================

  function activeSession(req) {
    if (!sessionId) return false;

    if (now() >= expiresAt) {
      sessionId = null;
      expiresAt = 0;

      return false;
    }

    const value = readCookie(req);

    return (
      value !== null &&
      timingSafeEqual(
        Buffer.from(value, "ascii"),
        Buffer.from(sessionId, "ascii")
      )
    );
  }

  // ==================================================
  // CREATION DU COOKIE
  // ==================================================

  function setCookie(res, value, maxAge) {
    res.setHeader(
      "Set-Cookie",
      COOKIE_NAME +
        "=" +
        value +
        "; Path=/api; HttpOnly; SameSite=Strict; Max-Age=" +
        maxAge
    );
  }

  // ==================================================
  // CONTROLE DES ACCES API
  // ==================================================

  function isAuthorized(req) {
    if (
      !secret ||
      req.headers.host !== expectedHost(req)
    ) {
      return false;
    }

    if (
      req.headers.origin !== undefined &&
      !sameOrigin(req)
    ) {
      return false;
    }

    if (
      req.method !== "GET" &&
      req.method !== "HEAD" &&
      !sameOrigin(req)
    ) {
      return false;
    }

    return activeSession(req);
  }

  // ==================================================
  // ROUTES DE SESSION
  // ==================================================

  function handleSession(req, res) {
    if (req.url !== "/api/session") {
      return false;
    }

    if (!secret) {
      json(res, 503, {
        error: "Sessions désactivées"
      });

      return true;
    }

    if (
      req.headers.host !== expectedHost(req) ||
      (
        req.headers.origin !== undefined &&
        !sameOrigin(req)
      )
    ) {
      json(res, 403, {
        error: "Accès interdit"
      });

      return true;
    }

    // GET : vérifier la session

    if (req.method === "GET") {
      if (activeSession(req)) {
        json(res, 200, {
          authenticated: true
        });
      } else {
        json(res, 401, {
          error: "Session absente ou expirée"
        });
      }

      return true;
    }

    // POST : créer une session

    if (req.method === "POST") {
      if (!sameOrigin(req)) {
        json(res, 403, {
          error: "Origine non autorisée"
        });

        return true;
      }

      if (!validBearer(req)) {
        json(res, 401, {
          error: "Authentification requise"
        });

        return true;
      }

      sessionId = randomBytes(32).toString("hex");

      expiresAt =
        now() + SESSION_SECONDS * 1000;

      setCookie(
        res,
        sessionId,
        SESSION_SECONDS
      );

      json(res, 200, {
        authenticated: true
      });

      return true;
    }

    // DELETE : fermer la session

    if (req.method === "DELETE") {
      if (!sameOrigin(req)) {
        json(res, 403, {
          error: "Origine non autorisée"
        });

        return true;
      }

      if (activeSession(req)) {
        sessionId = null;
        expiresAt = 0;
      }

      setCookie(res, "", 0);

      json(res, 204);

      return true;
    }

    // Méthodes non autorisées

    res.setHeader(
      "Allow",
      "GET, POST, DELETE"
    );

    json(res, 405, {
      error: "Méthode non autorisée"
    });

    return true;
  }

  return {
    handleSession,
    isAuthorized
  };
}

module.exports = {
  createSessionManager,
  SESSION_SECONDS
};