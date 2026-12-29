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