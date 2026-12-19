const path = require('node:path');
const framework = require('./lib/framework');
const InventoryStore = require('./lib/inventory-store');

const VALID_SIZES = new Set(['s', 'm', 'l']);

function validateItem(body) {
  const errors = [];
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { errors: ['Request body must be a JSON object.'] };
  }

  if (typeof body.name !== 'string' || body.name.trim().length === 0) {
    errors.push('"name" must be a non-empty string.');
  }
  if (typeof body.price !== 'number' || !Number.isFinite(body.price) || body.price < 0) {
    errors.push('"price" must be a non-negative finite number.');
  }
  if (typeof body.size !== 'string' || !VALID_SIZES.has(body.size)) {
    errors.push('"size" must be one of "s", "m", or "l".');
  }

  if (errors.length > 0) return { errors };
  return {
    value: {
      name: body.name.trim(),
      price: body.price,
      size: body.size
    }
  };
}

function success(res, data, statusCode = 200) {
  return res.status(statusCode).json({ success: true, data });
}

function failure(res, statusCode, code, message, details) {
  const error = { code, message };
  if (details) error.details = details;
  return res.status(statusCode).json({ success: false, error });
}

function createApp(options = {}) {
  const store = options.store || new InventoryStore(
    options.dataFile || path.join(__dirname, 'data', 'items.json')
  );
  const app = framework();

  app.use(framework.json());

  app.get('/', (req, res) => success(res, { message: 'Inventory API is running.' }));

  app.get('/items', async (req, res) => {
    success(res, await store.list());
  });

  app.get('/items/:id', async (req, res) => {
    const item = await store.find(req.params.id);
    if (!item) return failure(res, 404, 'ITEM_NOT_FOUND', 'Item not found.');
    return success(res, item);
  });

  app.post('/items', async (req, res) => {
    const result = validateItem(req.body);
    if (result.errors) {
      return failure(res, 400, 'VALIDATION_ERROR', 'Item details are invalid.', result.errors);
    }
    return success(res, await store.create(result.value), 201);
  });

  app.put('/items/:id', async (req, res) => {
    const result = validateItem(req.body);
    if (result.errors) {
      return failure(res, 400, 'VALIDATION_ERROR', 'Item details are invalid.', result.errors);
    }

    const item = await store.update(req.params.id, result.value);
    if (!item) return failure(res, 404, 'ITEM_NOT_FOUND', 'Item not found.');
    return success(res, item);
  });

  app.delete('/items/:id', async (req, res) => {
    const item = await store.remove(req.params.id);
    if (!item) return failure(res, 404, 'ITEM_NOT_FOUND', 'Item not found.');
    return success(res, item);
  });

  return app;
}

module.exports = { createApp };
