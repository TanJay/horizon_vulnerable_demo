'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { createApp } = require('../src/app');
const { createAuth } = require('../src/auth');

const auth = createAuth({
  secret: 'test-secret-that-is-long-enough-for-hs256',
  issuer: 'shipping-portal',
  tokenTtl: '5m',
});

async function withApp(overrides, fn) {
  const shipments = new Map([
    ['shp-1', { id: 'shp-1', ownerId: '7', status: 'in_transit' }],
    ['shp-2', { id: 'shp-2', ownerId: '7', status: 'delivered' }],
    ['shp-3', { id: 'shp-3', ownerId: '8', status: 'in_transit' }],
  ]);
  const notified = [];
  const app = createApp({
    auth,
    rates: { bestQuotes: async () => [{ carrier: 'Swiftly', service: 'standard', priceCents: 595, transitDays: 2 }] },
    notify: async (s, status) => notified.push([s.id, status]),
    shipments,
    now: () => new Date('2026-11-04T10:00:00Z'),
    ...overrides,
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const headers = { authorization: `Bearer ${auth.issueToken({ id: 7, role: 'merchant' })}`, 'content-type': 'application/json' };
  try {
    await fn({ base, headers, notified });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('health check is public', () =>
  withApp({}, async ({ base }) => {
    const res = await fetch(`${base}/health`);
    assert.equal(res.status, 200);
  }));

test('API routes require a bearer token', () =>
  withApp({}, async ({ base }) => {
    assert.equal((await fetch(`${base}/api/shipments`)).status, 401);
    const bad = await fetch(`${base}/api/shipments`, { headers: { authorization: 'Bearer nope' } });
    assert.equal(bad.status, 401);
  }));

test('quotes include delivery estimates', () =>
  withApp({}, async ({ base, headers }) => {
    const res = await fetch(`${base}/api/quotes`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ fromPostcode: 'EC1A 1BB', toPostcode: 'M1 1AE', weightGrams: 750 }),
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.quotes[0].delivery.arrivesOn, '2026-11-06');
  }));

test('carrier failures surface as 502', () =>
  withApp(
    {
      rates: {
        bestQuotes: async () => {
          const err = new Error('Request failed with status code 503');
          err.response = { status: 503 };
          throw err;
        },
      },
    },
    async ({ base, headers }) => {
      const res = await fetch(`${base}/api/quotes`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ fromPostcode: 'A', toPostcode: 'B', weightGrams: 1 }),
      });
      assert.equal(res.status, 502);
    },
  ));

test('shipments are scoped to the caller and can be grouped', () =>
  withApp({}, async ({ base, headers }) => {
    const grouped = await (await fetch(`${base}/api/shipments?groupBy=status`, { headers })).json();
    assert.deepEqual(Object.keys(grouped).sort(), ['delivered', 'in_transit']);
    assert.equal(grouped.in_transit.length, 1);
  }));

test('status updates notify the merchant webhook', () =>
  withApp({}, async ({ base, headers, notified }) => {
    const res = await fetch(`${base}/api/shipments/shp-1/status`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ status: 'delivered' }),
    });
    assert.equal(res.status, 200);
    assert.deepEqual(notified, [['shp-1', 'delivered']]);

    const other = await fetch(`${base}/api/shipments/shp-3/status`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ status: 'delivered' }),
    });
    assert.equal(other.status, 404);
  }));
