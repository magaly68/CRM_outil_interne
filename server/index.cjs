const http = require("node:http");
const path = require("node:path");
const { readFile } = require("node:fs/promises");

const {
  createContactsApi
} = require("./contacts-api.cjs");

const {
  createSessionManager
} = require("./session.cjs");

// Configuration

const HOST = "127.0.0.1";
const DEFAULT_PORT = 3000;
const ROOT = path.resolve(__dirname, "..");

// Types de contenu

const HTML = "text/html; charset=utf-8";
const CSS = "text/css; charset=utf-8";
const JS = "text/javascript; charset=utf-8";

// Liste des fichiers autorisés

const assets = new Map([
  ["/", ["index.html", HTML]],
  ["/index.html", ["index.html", HTML]],
  ["/app.js", ["app.js", JS]],
  ["/calendar.js", ["calendar.js", JS]],
  ["/billing.js", ["billing.js", JS]],
  ["/enhancements.js", ["enhancements.js", JS]],
  ["/zenstyle.css", ["zenstyle.css", CSS]],
  ["/styles.css", ["styles.css", CSS]],
  ["/css/app.css", ["css/app.css", CSS]],
  ["/css/calendar.css", ["css/calendar.css", CSS]],
  ["/css/billing.css", ["css/billing.css", CSS]],
  ["/css/enhancements.css", ["css/enhancements.css", CSS]],
  ["/css/navigation.css", ["css/navigation.css", CSS]],
]);

// Validation du port

function readPort(value = String(DEFAULT_PORT)) {
  if (!/^\d+$/.test(value)) {
    throw new Error(
      "PORT doit être un entier entre 1 et 65535."
    );
  }

  const port = Number(value);

  if (
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535
  ) {
    throw new Error(
      "PORT doit être un entier entre 1 et 65535."
    );
  }

  return port;
}

// Réponse JSON

function sendJson(res, status, payload) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });

  res.end(JSON.stringify(payload));
}

// Service des ressources statiques

async function serveAsset(req, res, asset) {
  if (
    req.method !== "GET" &&
    req.method !== "HEAD"
  ) {
    res.setHeader("Allow", "GET, HEAD");

    return sendJson(res, 405, {
      error: "Méthode non autorisée"
    });
  }

  const [filename, mime] = asset;

  try {
    const content = await readFile(
      path.join(ROOT, filename)
    );

    res.writeHead(200, {
      "Content-Type": mime,
      "Content-Length": content.length,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });

    res.end(
      req.method === "HEAD"
        ? undefined
        : content
    );
  } catch (error) {
    if (error.code === "ENOENT") {
      return sendJson(res, 404, {
        error: "Fichier introuvable"
      });
    }

    console.error(
      "Erreur de lecture d'une ressource :",
      filename,
      error.code
    );

    return sendJson(res, 500, {
      error: "Erreur interne du serveur"
    });
  }
}

// Création du serveur HTTP

function createServer(options = {}) {
  const sessions = createSessionManager({
    token: options.token ?? null,
    now: options.sessionNow ?? Date.now,
  });

  const handleContacts = createContactsApi({
    ...options,
    isSessionAuthorized: sessions.isAuthorized,
  });

  return http.createServer(async (req, res) => {
    if (sessions.handleSession(req, res)) return;

    if (await handleContacts(req, res)) return;

    // Route de vérification du serveur

    if (req.url === "/api/health") {
      if (req.method !== "GET") {
        res.setHeader("Allow", "GET");

        return sendJson(res, 405, {
          error: "Méthode non autorisée"
        });
      }

      return sendJson(res, 200, {
        status: "ok",
        service: "ClairCRM",
      });
    }

    // Ressources autorisées

    const asset = assets.get(req.url);

    if (asset) {
      return serveAsset(req, res, asset);
    }

    // Toutes les autres routes sont refusées

    return sendJson(res, 404, {
      error: "Route introuvable"
    });
  });
}

// Démarrage du serveur

if (require.main === module) {
  try {
    const port = readPort(process.env.PORT);
    const token =
  process.env.CLAIRCRM_API_TOKEN || null;

let contacts = null;

if (token) {
  const {
    openDatabase
  } = require("./database.cjs");

  const {
    createContactRepository
  } = require("./contacts.cjs");

  const db = openDatabase(":memory:");

  contacts = createContactRepository(db);

  // Base temporaire réservée au développement.
}

const server = createServer({
  contacts,
  token
});

    server.on("error", (error) => {
      console.error(
        "Impossible de démarrer ClairCRM :",
        error.message
      );

      process.exitCode = 1;
    });

    server.listen(port, HOST, () => {
      console.log(
        `Serveur ClairCRM : http://${HOST}:${port}/`
      );
    });
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

// Export pour les tests

module.exports = {
  createServer,
  readPort,
  HOST,
};