const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { afterEach, beforeEach, test } = require('node:test');
const { createApp } = require('../app');

let directory;
let server;
let baseUrl;

beforeEach(async () => {
  directory = await fs.mkdtemp(path.join(os.tmpdir(), 'inventory-api-'));
  server = createApp({ dataFile: path.join(directory, 'items.json') })
    .listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

afterEach(async () => {
  if (server) await new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
  if (directory) await fs.rm(directory, { recursive: true, force: true });
});

test('creates, reads, updates, and deletes inventory items with a consistent envelope', async () => {
  const createdResponse = await fetch(`${baseUrl}/items`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Desk lamp', price: 24.5, size: 'm' })
  });
  assert.equal(createdResponse.status, 201);
  const created = await createdResponse.json();
  assert.equal(created.success, true);
  assert.deepEqual(
    { name: created.data.name, price: created.data.price, size: created.data.size },
    { name: 'Desk lamp', price: 24.5, size: 'm' }
  );
  assert.ok(created.data.id);

  const listedResponse = await fetch(`${baseUrl}/items`);
  const listed = await listedResponse.json();
  assert.equal(listed.success, true);
  assert.deepEqual(listed.data, [created.data]);

  const updatedResponse = await fetch(`${baseUrl}/items/${created.data.id}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Floor lamp', price: 35, size: 'l' })
  });
  const updated = await updatedResponse.json();
  assert.equal(updated.success, true);
  assert.deepEqual(updated.data, {
    id: created.data.id,
    name: 'Floor lamp',
    price: 35,
    size: 'l'
  });

  const deletedResponse = await fetch(`${baseUrl}/items/${created.data.id}`, { method: 'DELETE' });
  const deleted = await deletedResponse.json();
  assert.equal(deleted.success, true);
  assert.deepEqual(deleted.data, updated.data);

  const missingResponse = await fetch(`${baseUrl}/items/${created.data.id}`);
  const missing = await missingResponse.json();
  assert.equal(missingResponse.status, 404);
  assert.deepEqual(missing, {
    success: false,
    error: { code: 'ITEM_NOT_FOUND', message: 'Item not found.' }
  });
});

test('validates item attributes and rejects malformed JSON', async () => {
  const invalidResponse = await fetch(`${baseUrl}/items`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: ' ', price: -1, size: 'extra-large' })
  });
  const invalid = await invalidResponse.json();
  assert.equal(invalidResponse.status, 400);
  assert.equal(invalid.success, false);
  assert.equal(invalid.error.code, 'VALIDATION_ERROR');
  assert.equal(invalid.error.details.length, 3);

  const malformedResponse = await fetch(`${baseUrl}/items`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{"name":'
  });
  const malformed = await malformedResponse.json();
  assert.equal(malformedResponse.status, 400);
  assert.equal(malformed.error.code, 'INVALID_JSON');
});

test('persists inventory data to the configured JSON file', async () => {
  await fetch(`${baseUrl}/items`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Notebook', price: 3, size: 's' })
  });

  const contents = await fs.readFile(path.join(directory, 'items.json'), 'utf8');
  const items = JSON.parse(contents);
  assert.equal(items.length, 1);
  assert.equal(items[0].name, 'Notebook');
});
