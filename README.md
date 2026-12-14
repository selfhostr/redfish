# redfish

A self-hosted platform for authorized security awareness campaigns and training, run against your own organization.

[Docs](https://selfhostr.io/redfish/docs/) · Source: [GitHub](https://github.com/selfhostr/redfish) · [CodeFloe (mirror)](https://codefloe.com/selfhostr/redfish)

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

## Quickstart

```sh
git clone https://github.com/selfhostr/redfish.git && cd redfish
cp .env.example .env     # set REDFISH_SECRET_KEY: openssl rand -base64 32
docker compose up -d
```

The app answers on <http://localhost:3000> and `GET /health` returns `{"status":"ok"}`. Images: `ghcr.io/selfhostr/redfish` and `codefloe.com/selfhostr/redfish`. The SQLite database lives in `data/`: back it up. Creating the first operator account, production setup and reverse proxy are in the [docs](https://selfhostr.io/redfish/docs/).

## Features

- Organizations, targets by CSV import, campaigns with scheduled launch.
- Per-organization sending profiles, with SMTP credentials encrypted at rest.
- Open and click tracking through unique links, with detection of mail scanners and bots.
- A click lands on an awareness page; no credential is captured, by design.
- Funnel report per campaign, in the browser or as PDF.
- Bring your own scenarios, created in-app or imported as a JSON bundle.
- Daily anonymization of expired targets, with configurable retention.

## Limits

- Authorized use only: written agreement from the target organization is required.
- A single SQLite database and a single worker: it targets one team, not a horizontally scaled service.
- No scenario is shipped: you create or import your own before running a campaign.
- Alpha: releases are 0.x and anything may change between minor versions.

## License

MIT, see [LICENSE](LICENSE). Provided "as is", without warranty of any kind.
