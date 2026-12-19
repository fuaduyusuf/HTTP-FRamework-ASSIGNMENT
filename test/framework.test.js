const assert = require('node:assert/strict');
const { test } = require('node:test');
const framework = require('../lib/framework');

test('JSON middleware rejects request bodies larger than its configured limit', async () => {
  const app = framework();
  app.use(framework.json({ limit: 8 }));
  app.post('/echo', (req, res) => res.json({ body: req.body }));

  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));

  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/echo`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"value":"too long"}'
    });
    const result = await response.json();

    assert.equal(response.status, 413);
    assert.equal(result.success, false);
    assert.equal(result.error.code, 'PAYLOAD_TOO_LARGE');
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
});
