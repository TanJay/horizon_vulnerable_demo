'use strict';

const _ = require('lodash');
const minimist = require('minimist');

const DEFAULTS = {
  port: 8080,
  carrier: {
    baseUrl: 'https://rates.example-carrier.test',
    timeoutMs: 5000,
  },
  auth: {
    issuer: 'shipping-portal',
    tokenTtl: '1h',
  },
  trackingWebhookUrl: null,
};

// Builds runtime configuration from defaults, environment and CLI flags
// (flags win), e.g. `node src/server.js --port 9000 --carrier-url http://...`.
function loadConfig(argv = process.argv.slice(2), env = process.env) {
  const args = minimist(argv, {
    string: ['carrier-url', 'jwt-secret', 'tracking-webhook'],
    alias: { p: 'port' },
  });

  const fromEnv = {
    port: env.PORT ? Number(env.PORT) : undefined,
    carrier: { baseUrl: env.CARRIER_URL },
    auth: { secret: env.JWT_SECRET },
    trackingWebhookUrl: env.TRACKING_WEBHOOK_URL,
  };
  const fromArgs = {
    port: args.port !== undefined ? Number(args.port) : undefined,
    carrier: { baseUrl: args['carrier-url'] },
    auth: { secret: args['jwt-secret'] },
    trackingWebhookUrl: args['tracking-webhook'],
  };

  const config = _.merge({}, DEFAULTS, prune(fromEnv), prune(fromArgs));
  if (!config.auth.secret || config.auth.secret.length < 32) {
    throw new Error('JWT secret must be set (JWT_SECRET or --jwt-secret) and at least 32 characters long');
  }
  return config;
}

// Drops undefined leaves so they do not override earlier sources.
function prune(obj) {
  return _.omitBy(
    _.mapValues(obj, (v) => (_.isPlainObject(v) ? prune(v) : v)),
    (v) => v === undefined || (_.isPlainObject(v) && _.isEmpty(v)),
  );
}

module.exports = { loadConfig, DEFAULTS };
