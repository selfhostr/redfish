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
party. redfish runs on your server, captures no credentials by design, and deletes expired targets on
its own.

## Features

- Organizations, targets imported by CSV, campaigns with a scheduled launch
- Sending profiles per organization, with SMTP credentials encrypted at rest
- Open and click tracking through unique links, with mail scanners and bots detected
- A click lands on an awareness page: no credential is ever captured
- Funnel report per campaign, in the browser or as PDF
- Your own scenarios, written in the app or imported as a JSON bundle

## Quick Setup

1. [Install Docker](https://docs.docker.com/install/)
2. Create a docker-compose.yml file similar to this:

```yml
services:
  web:
    image: ghcr.io/selfhostr/redfish:latest   # or codefloe.com/selfhostr/redfish:latest
    restart: unless-stopped
    environment:
      REDFISH_SECRET_KEY: change-me   # openssl rand -base64 32
    ports:
      - '127.0.0.1:3000:3000'
    volumes:
      - ./data:/app/data

  worker:
    image: ghcr.io/selfhostr/redfish:latest
    command: ['node', 'build/worker.js']
    restart: unless-stopped
    environment:
      REDFISH_SECRET_KEY: change-me   # the same key
    volumes:
      - ./data:/app/data
```

This is the bare minimum configuration required. See the [documentation](https://selfhostr.io/redfish/docs/) for more.

3. Bring up your stack by running

```bash
docker compose up -d
```

4. Open redfish

Open [http://127.0.0.1:3000](http://127.0.0.1:3000) and create the first operator account as described in
the [documentation](https://selfhostr.io/redfish/docs/). Use it only with written agreement from the
organization you test.

## Contributing

Pull requests are welcome against `main`. All checks must pass before a change is merged.

The code is also mirrored on [CodeFloe](https://codefloe.com/selfhostr/redfish).

## Getting Support

1. [Found a bug?](https://github.com/selfhostr/redfish/issues)
2. [Documentation](https://selfhostr.io/redfish/docs/)

## License

MIT
