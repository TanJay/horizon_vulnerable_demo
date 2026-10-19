'use strict';

const express = require('express');
const _ = require('lodash');
const { estimateDelivery } = require('./delivery');

const STATUSES = ['label_created', 'in_transit', 'delivered', 'exception'];

function createApp({ auth, rates, notify, shipments = new Map(), now = () => new Date() }) {
  const app = express();
  app.use(express.json({ limit: '32kb' }));

  app.get('/health', (req, res) => res.json({ status: 'ok' }));

  app.post('/api/quotes', auth.requireAuth, async (req, res, next) => {
    try {
      const { fromPostcode, toPostcode, weightGrams } = req.body || {};
      if (!fromPostcode || !toPostcode || !(weightGrams > 0)) {
        return res.status(400).json({ error: 'fromPostcode, toPostcode and weightGrams are required' });
      }
      const quotes = await rates.bestQuotes({ fromPostcode, toPostcode, weightGrams });
      const orderedAt = now();
      return res.json({
        quotes: quotes.map((q) => _.assign({}, q, { delivery: estimateDelivery(orderedAt, q.transitDays) })),
      });
    } catch (err) {
      return next(err);
    }
  });

  app.get('/api/shipments', auth.requireAuth, (req, res) => {
    const mine = Array.from(shipments.values()).filter((s) => s.ownerId === req.user.sub);
    res.json(req.query.groupBy === 'status' ? _.groupBy(mine, 'status') : mine);
  });

  app.patch('/api/shipments/:id/status', auth.requireAuth, async (req, res, next) => {
    const shipment = shipments.get(req.params.id);
    if (!shipment || shipment.ownerId !== req.user.sub) {
      return res.status(404).json({ error: 'shipment not found' });
    }
    const { status } = req.body || {};
    if (!_.includes(STATUSES, status)) {
      return res.status(400).json({ error: `status must be one of ${STATUSES.join(', ')}` });
    }
    shipment.status = status;
    try {
      await notify(shipment, status);
    } catch (err) {
      req.app.locals.lastWebhookError = err.message;
    }
    return res.json(shipment);
  });

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    const status = err.response ? 502 : 500;
    res.status(status).json({ error: status === 502 ? 'carrier unavailable' : 'internal error' });
  });

  return app;
}

module.exports = { createApp, STATUSES };
