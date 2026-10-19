'use strict';

const axios = require('axios');
const _ = require('lodash');

function createCarrierHttp({ baseUrl, timeoutMs }) {
  return axios.create({
    baseURL: baseUrl,
    timeout: timeoutMs,
    headers: { Accept: 'application/json' },
  });
}

// `http` is anything with an axios-style `get(url, { params })` method.
function createRatesClient(http) {
  async function fetchQuotes(shipment) {
    const response = await http.get('/v1/rates', {
      params: {
        from: shipment.fromPostcode,
        to: shipment.toPostcode,
        weight_g: shipment.weightGrams,
      },
    });
    const quotes = (response.data && response.data.quotes) || [];
    return quotes.map((q) => ({
      carrier: q.carrier,
      service: q.service,
      priceCents: Math.round(Number(q.price) * 100),
      transitDays: Number(q.transit_days),
    }));
  }

  // Cheapest quote per service level ("standard", "express", ...).
  async function bestQuotes(shipment) {
    const quotes = await fetchQuotes(shipment);
    const byService = _.groupBy(quotes, 'service');
    return _.sortBy(
      _.map(byService, (options) => _.minBy(options, 'priceCents')),
      ['priceCents', 'transitDays'],
    );
  }

  return { fetchQuotes, bestQuotes };
}

module.exports = { createCarrierHttp, createRatesClient };
