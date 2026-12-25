const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../service-app');

async function withServer(app, run) {
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  try { await run(`http://127.0.0.1:${server.address().port}`); }
  finally { await new Promise(resolve => server.close(resolve)); }
}

test('identity service reports health and metrics', async () => {
  await withServer(createApp('identity'), async base => {
    const health = await fetch(`${base}/health`);
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { status: 'OK', service: 'identity' });
    const metrics = await fetch(`${base}/metrics`);
    assert.equal(metrics.status, 200);
    assert.match(await metrics.text(), /noteflow_process_resident_memory_bytes/);
  });
});

test('notes service keeps auth routes on the identity service', async () => {
  await withServer(createApp('notes'), async base => {
    assert.equal((await fetch(`${base}/health`)).status, 200);
    assert.equal((await fetch(`${base}/api/auth/login`, { method: 'POST' })).status, 404);
  });
});
