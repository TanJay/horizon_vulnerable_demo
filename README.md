# shipping-portal

Backend for the merchant shipping portal (demo project). Merchants use it to
compare carrier rates, see estimated delivery dates and track their
shipments.

## Features

- **Rate quotes** – `POST /api/quotes` asks the carrier rates API for quotes
  and returns the cheapest option per service level, each with an estimated
  delivery date (business days only, 15:00 UTC dispatch cutoff).
- **Shipments** – `GET /api/shipments` lists the caller's shipments,
  optionally grouped with `?groupBy=status`.
- **Status updates** – `PATCH /api/shipments/:id/status` records a status
  change and posts it to the merchant's tracking webhook.
- **Auth** – all `/api` routes require an HS256 bearer token.

## Running locally

```sh
nvm use
npm ci --ignore-scripts
JWT_SECRET=$(openssl rand -hex 32) npm start -- --port 8080 --carrier-url https://rates.example-carrier.test
npm test
```

Configuration can come from the environment (`PORT`, `CARRIER_URL`,
`JWT_SECRET`, `TRACKING_WEBHOOK_URL`) or from flags (`--port`,
`--carrier-url`, `--jwt-secret`, `--tracking-webhook`); flags win.

## Deployment

The service is built with the root `Dockerfile` and deployed by Jenkins
(`Jenkinsfile`: Install, Test).
