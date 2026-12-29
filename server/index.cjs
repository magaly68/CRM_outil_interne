const http = require("node:http");

const HOST = "127.0.0.1";
const DEFAULT_PORT = 3000;

// Configuration du port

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

// Création du serveur HTTP

function createServer() {
  return http.createServer((req, res) => {
    if (req.url !== "/api/health") {
      return sendJson(res, 404, {
        error: "Route introuvable",
      });
    }

    if (req.method !== "GET") {
      res.setHeader("Allow", "GET");

      return sendJson(res, 405, {
        error: "Méthode non autorisée",
      });
    }

    return sendJson(res, 200, {
      status: "ok",
      service: "ClairCRM",
    });
  });
}

// Démarrage du serveur

if (require.main === module) {
  try {
    const port = readPort(process.env.PORT);
    const server = createServer();

    server.on("error", (error) => {
      console.error(
        "Impossible de démarrer ClairCRM :",
        error.message
      );

      process.exitCode = 1;
    });

    server.listen(port, HOST, () => {
      console.log(
        `Serveur ClairCRM : http://${HOST}:${port}/api/health`
      );
    });
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

// Export pour les tests automatisés

module.exports = {
  createServer,
  readPort,
  HOST,
};