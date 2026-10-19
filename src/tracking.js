'use strict';

const request = require('request');

// Posts shipment status changes to the merchant's webhook.
function createTrackingNotifier({ webhookUrl, send = request.post }) {
  return function notify(shipment, status) {
    return new Promise((resolve, reject) => {
      if (!webhookUrl) return resolve({ skipped: true });
      send(
        {
          url: webhookUrl,
          json: true,
          timeout: 3000,
          body: { shipmentId: shipment.id, status, at: new Date().toISOString() },
        },
        (err, res) => {
          if (err) return reject(err);
          if (res.statusCode >= 400) return reject(new Error(`webhook responded ${res.statusCode}`));
          return resolve({ delivered: true, statusCode: res.statusCode });
        },
      );
    });
  };
}

module.exports = { createTrackingNotifier };
