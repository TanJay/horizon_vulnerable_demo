'use strict';

const moment = require('moment');

const CUTOFF_HOUR_UTC = 15;

// Carriers do not move parcels on weekends; transit days are business days.
function addBusinessDays(start, days) {
  const date = moment.utc(start);
  let remaining = days;
  while (remaining > 0) {
    date.add(1, 'day');
    if (date.isoWeekday() <= 5) remaining -= 1;
  }
  return date;
}

// Orders placed after the daily cutoff, or on a weekend, ship next business day.
function shipDate(orderedAt) {
  const ordered = moment.utc(orderedAt);
  const sameDay = ordered.isoWeekday() <= 5 && ordered.hour() < CUTOFF_HOUR_UTC;
  return sameDay ? ordered.clone().startOf('day') : addBusinessDays(ordered.clone().startOf('day'), 1);
}

function estimateDelivery(orderedAt, transitDays) {
  const ships = shipDate(orderedAt);
  const arrives = addBusinessDays(ships, transitDays);
  return {
    shipsOn: ships.format('YYYY-MM-DD'),
    arrivesOn: arrives.format('YYYY-MM-DD'),
    label: arrives.format('ddd D MMM'),
  };
}

module.exports = { addBusinessDays, estimateDelivery, shipDate, CUTOFF_HOUR_UTC };
