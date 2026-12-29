const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");

const {
  createServer,
  readPort,
  HOST
} = require("../server/index.cjs");

let server;
let baseUrl;

// Initialisation du serveur de test

before(async () => {
  server = createServer();

  const ready = once(server, "listening");

  server.listen(0, HOST);

  await ready;

  const address = server.address();

  baseUrl = `http://${HOST}:${address.port}`;
});

// Arrêt du serveur après les tests

after(async () => {
  if (!server?.listening) return;

  await new Promise((resolve, reject) => {
    server.close(error =>
      error ? reject(error) : resolve()
    );
  });
});

// Test 1 : adresse locale

test("Le serveur écoute uniquement sur l'adresse locale", () => {
  assert.equal(
    server.address().address,
    "127.0.0.1"
  );
});

// Test 2 : fonctionnement de l'API

test("La route de santé répond correctement", async () => {
  const response = await fetch(
    baseUrl + "/api/health"
  );

  assert.equal(response.status, 200);

  assert.deepEqual(await response.json(), {
    status: "ok",
    service: "ClairCRM",
  });
});

// Test 3 : en-têtes HTTP

test("La réponse JSON ne doit pas être mise en cache", async () => {
  const response = await fetch(
    baseUrl + "/api/health"
  );

  assert.equal(
    response.headers.get("content-type"),
    "application/json; charset=utf-8"
  );

  assert.equal(
    response.headers.get("cache-control"),
    "no-store"
  );

  assert.equal(
    response.headers.get("x-content-type-options"),
    "nosniff"
  );

  await response.text();
});

// Test 4 : route inexistante

test("Une route inconnue renvoie une erreur 404", async () => {
  const response = await fetch(
    baseUrl + "/api/inconnue"
  );

  assert.equal(response.status, 404);

  assert.deepEqual(await response.json(), {
    error: "Route introuvable",
  });
});

// Test 5 : méthode HTTP interdite

test("Une méthode non autorisée renvoie une erreur 405", async () => {
  const response = await fetch(
    baseUrl + "/api/health",
    {
      method: "POST",
    }
  );

  assert.equal(response.status, 405);

  assert.equal(
    response.headers.get("allow"),
    "GET"
  );

  await response.text();
});

// Test 6 : protection des fichiers privés

test("Les fichiers de configuration et données ne sont pas servis", async () => {
  for (const route of [
    "/.env",
    "/data/claircrm.sqlite",
    "/.git/config"
  ]) {
    const response = await fetch(
      baseUrl + route
    );

    assert.equal(response.status, 404);

    await response.text();
  }
});

// Test 7 : validation du port

test("Le port est configurable et les valeurs invalides sont refusées", () => {
  assert.equal(readPort(), 3000);
  assert.equal(readPort("3001"), 3001);

  for (const value of [
    "",
    "abc",
    "-1",
    "0",
    "65536",
    "3.5"
  ]) {
    assert.throws(
      () => readPort(value),
      /PORT/
    );
  }
});

// Test 8 : affichage de la page d'accueil

test("La page d'accueil est accessible depuis le serveur", async () => {
  for (const route of ["/", "/index.html"]) {
    const response = await fetch(baseUrl + route);

    assert.equal(response.status, 200);

    assert.match(
      response.headers.get("content-type"),
      /^text\/html/
    );

    const html = await response.text();

    assert.ok(
      html.includes('id="formDialog"')
    );
  }
});

// Test 9 : chargement des ressources

test("Toutes les ressources CSS et JavaScript sont accessibles", async () => {
  const routes = [
    "/app.js",
    "/calendar.js",
    "/billing.js",
    "/enhancements.js",
    "/styles.css",
    "/zenstyle.css",
    "/css/app.css",
    "/css/calendar.css",
    "/css/billing.css",
    "/css/enhancements.css",
    "/css/navigation.css",
  ];

  for (const route of routes) {
    const response = await fetch(
      baseUrl + route
    );

    assert.equal(
      response.status,
      200,
      route
    );

    const expected = route.endsWith(".js")
      ? "text/javascript; charset=utf-8"
      : "text/css; charset=utf-8";

    assert.equal(
      response.headers.get("content-type"),
      expected,
      route
    );

    await response.arrayBuffer();
  }
});

// Test 10 : méthode HEAD

test("HEAD retourne les en-têtes sans contenu", async () => {
  const response = await fetch(
    baseUrl + "/",
    {
      method: "HEAD"
    }
  );

  assert.equal(response.status, 200);

  assert.ok(
    Number(
      response.headers.get("content-length")
    ) > 0
  );

  assert.equal(
    await response.text(),
    ""
  );
});

// Test 11 : refus des méthodes d'écriture

test("Les fichiers statiques refusent les méthodes d'écriture", async () => {
  const response = await fetch(
    baseUrl + "/app.js",
    {
      method: "POST"
    }
  );

  assert.equal(response.status, 405);

  assert.equal(
    response.headers.get("allow"),
    "GET, HEAD"
  );

  await response.text();
});

// Test 12 : protection des fichiers internes

test("Le serveur ne publie pas les fichiers internes", async () => {
  const routes = [
    "/server/index.cjs",
    "/tests/server.test.cjs",
    "/package.json",
    "/README.md",
    "/backups/test.json",
    "/css/",
    "/css/%2e%2e%2f.git/config",
  ];

  for (const route of routes) {
    const response = await fetch(
      baseUrl + route
    );

    assert.equal(
      response.status,
      404,
      route
    );

    await response.text();
  }
});