'use strict';

const { loadConfig } = require('./config');
const { createApp } = require('./app');
const { createAuth } = require('./auth');
const { createCarrierHttp, createRatesClient } = require('./rates');
const { createTrackingNotifier } = require('./tracking');

const config = loadConfig();

const app = createApp({
  auth: createAuth(config.auth),
  rates: createRatesClient(createCarrierHttp(config.carrier)),
  notify: createTrackingNotifier({ webhookUrl: config.trackingWebhookUrl }),
});

app.listen(config.port, () => {
  console.log(`shipping-portal listening on :${config.port}`);
});
