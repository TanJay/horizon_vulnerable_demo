'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { loadConfig } = require('../src/config');
const { estimateDelivery, addBusinessDays } = require('../src/delivery');
const { createRatesClient } = require('../src/rates');
const { createAuth } = require('../src/auth');
const { createTrackingNotifier } = require('../src/tracking');

const SECRET = 'test-secret-that-is-long-enough-for-hs256';

test('config: CLI flags override environment and defaults', () => {
  const config = loadConfig(['--port', '9100', '--carrier-url', 'http://carrier.local'], {
    PORT: '7000',
    JWT_SECRET: SECRET,
  });
  assert.equal(config.port, 9100);
  assert.equal(config.carrier.baseUrl, 'http://carrier.local');
  assert.equal(config.carrier.timeoutMs, 5000);
  assert.equal(config.auth.secret, SECRET);
  assert.equal(config.auth.issuer, 'shipping-portal');
});

test('config: refuses a short JWT secret', () => {
  assert.throws(() => loadConfig([], { JWT_SECRET: 'short' }), /at least 32 characters/);
});

test('delivery: skips weekends', () => {
  // Friday + 1 business day = Monday
  assert.equal(addBusinessDays('2026-11-06', 1).format('YYYY-MM-DD'), '2026-11-09');
});

test('delivery: orders after cutoff ship next business day', () => {
  const before = estimateDelivery('2026-11-04T10:00:00Z', 2); // Wednesday morning
  assert.deepEqual(before, { shipsOn: '2026-11-04', arrivesOn: '2026-11-06', label: 'Fri 6 Nov' });
  const after = estimateDelivery('2026-11-06T16:30:00Z', 1); // Friday after cutoff
  assert.equal(after.shipsOn, '2026-11-09');
  assert.equal(after.arrivesOn, '2026-11-10');
});

test('rates: picks the cheapest quote per service', async () => {
  const calls = [];
  const http = {
    async get(url, options) {
      calls.push({ url, params: options.params });
      return {
        data: {
          quotes: [
            { carrier: 'NorthPost', service: 'standard', price: '6.40', transit_days: 3 },
            { carrier: 'Swiftly', service: 'standard', price: '5.95', transit_days: 4 },
            { carrier: 'Swiftly', service: 'express', price: '12.10', transit_days: 1 },
          ],
        },
      };
    },
  };
  const quotes = await createRatesClient(http).bestQuotes({ fromPostcode: 'EC1A 1BB', toPostcode: 'M1 1AE', weightGrams: 750 });
  assert.deepEqual(calls[0], { url: '/v1/rates', params: { from: 'EC1A 1BB', to: 'M1 1AE', weight_g: 750 } });
  assert.deepEqual(quotes.map((q) => [q.carrier, q.service, q.priceCents]), [
    ['Swiftly', 'standard', 595],
    ['Swiftly', 'express', 1210],
  ]);
});

test('auth: tokens round-trip and wrong issuers are rejected', () => {
  const auth = createAuth({ secret: SECRET, issuer: 'shipping-portal', tokenTtl: '5m' });
  const claims = auth.verifyToken(auth.issueToken({ id: 42, role: 'merchant' }));
  assert.equal(claims.sub, '42');
  assert.equal(claims.role, 'merchant');

  const other = createAuth({ secret: SECRET, issuer: 'someone-else', tokenTtl: '5m' });
  assert.throws(() => auth.verifyToken(other.issueToken({ id: 1, role: 'merchant' })));
});

test('tracking: posts status changes to the webhook', async () => {
  const sent = [];
  const notify = createTrackingNotifier({
    webhookUrl: 'https://merchant.example/hooks/tracking',
    send: (opts, cb) => {
      sent.push(opts);
      cb(null, { statusCode: 204 });
    },
  });
  const result = await notify({ id: 'shp-1' }, 'in_transit');
  assert.deepEqual(result, { delivered: true, statusCode: 204 });
  assert.equal(sent[0].body.status, 'in_transit');

  const skipped = await createTrackingNotifier({ webhookUrl: null })({ id: 'shp-1' }, 'delivered');
  assert.deepEqual(skipped, { skipped: true });
});
