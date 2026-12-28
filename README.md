<p align="center">
	<img src="https://img.shields.io/badge/license-MIT-blue.svg?style=for-the-badge">
	<a href="https://github.com/selfhostr/redfish/stargazers">
		<img src="https://img.shields.io/github/stars/selfhostr/redfish.svg?style=for-the-badge">
	</a>
	<br><br>
	<picture>
		<source media="(prefers-color-scheme: dark)" srcset="docs/assets/logo-dark.svg">
		<img src="docs/assets/logo-light.svg" width="300" alt="redfish">
	</picture>
</p>

redfish is a self-hosted platform for authorized security awareness campaigns, run against your own
organization. It comes as a pre-built Docker image.

- [Quick Setup](#quick-setup)
- [Full Setup](https://selfhostr.io/redfish/docs/)
- [Screenshots](https://selfhostr.io/redfish/docs/screenshots/)

## Project Goal

Teams should be able to test and train their own people without sending their staff list to a third
party. redfish runs on your server, captures no credentials by design, and anonymizes
people on its own once the retention period is over.

## Features

- Organizations, targets imported by CSV, campaigns with a scheduled launch
- Sending profiles per organization, with SMTP credentials encrypted at rest
- Open and click tracking through unique links, with mail scanners and bots detected
- A click lands on an awareness page: no credential is ever captured
- Funnel report per campaign, in the browser or printed as PDF; results per person only if the
  agreement allows it
- Signed agreement attached to the campaign, access and erasure requests, retention period per client
- Your own scenarios, written in the app or imported as a JSON bundle

## Quick Setup

redfish needs a server with Docker, two host names pointing to it (one for the dashboard, one for the
tracking links) and a reverse proxy that provides HTTPS.

1. [Install Docker](https://docs.docker.com/install/)
2. Create a docker-compose.yml file similar to this:

```yml
x-redfish: &redfish
  image: ghcr.io/selfhostr/redfish:latest
  restart: unless-stopped
  environment:
    REDFISH_SECRET_KEY: change-me # openssl rand -base64 32
    DASHBOARD_HOST: redfish.example.org
    TRACKING_HOST: go.example.org
    HOST_HEADER: x-forwarded-host
    PROTOCOL_HEADER: x-forwarded-proto
    ADDRESS_HEADER: x-forwarded-for
  volumes:
    - ./data:/app/data

services:
  web:
    <<: *redfish
    ports:
      - '127.0.0.1:3000:3000'

  worker:
    <<: *redfish
    command: ['node', 'build/worker.js']
    depends_on:
      web:
        condition: service_healthy
```

3. Bring up your stack and create the first account

```bash
mkdir -p data && sudo chown 1000:1000 data
docker compose up -d
docker compose run --rm -e SEED_EMAIL=you@example.org -e SEED_PASSWORD='a-long-password' \
  -e SEED_ROLE=superadmin web node build/seed.js
```

4. Point your reverse proxy at `127.0.0.1:3000` for both host names, for example with Caddy:

```
redfish.example.org, go.example.org {
	reverse_proxy 127.0.0.1:3000
}
```

Then sign in at `https://redfish.example.org`. The `install.sh` script does all of this interactively. See
the [documentation](https://selfhostr.io/redfish/docs/) for more, and [Microsoft 365](docs/microsoft-365.md)
before a campaign on a Microsoft 365 tenant.

Use redfish only with written agreement from the organization you test.

## Limits

- The interface is in French only. Scenarios can be in any language.
- No scenario is shipped: you write or import your own.
- Open rates are a lower bound: many mail clients block the tracking pixel.
- Security gateways follow links. redfish filters the ones it recognizes, not all of them.

## Contributing

Pull requests are welcome against `main`. All checks must pass before a change is merged.

The code is also mirrored on [CodeFloe](https://codefloe.com/selfhostr/redfish).

## Getting Support

1. [Found a bug?](https://github.com/selfhostr/redfish/issues)
2. [Documentation](https://selfhostr.io/redfish/docs/)

## License

MIT
