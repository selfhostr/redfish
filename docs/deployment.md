# Production deployment

## Guided install

On a fresh VPS (Debian/Ubuntu or similar), run
`./install.sh` from the repository root. It asks for the two host names, the
public URL and the proxy header, generates `REDFISH_SECRET_KEY`, writes a
`chmod 600` `.env` (backing up any existing one), optionally enables the mail
module, starts the stack, waits for `/health` and creates the first administrator (superadmin role).
Before starting, it makes `./data` owned by uid 1000 (the `node` user of the image),
which the non-root containers need to create the SQLite database; `./data/mail` is left untouched.
Missing prerequisites (curl, openssl, Docker and the Compose v2 plugin) are installed
after confirmation, which needs root or `sudo`; it can be re-run safely. The sections below describe the
same settings for a manual install.

The `runtime` image listens on plain HTTP on port 3000, so HTTPS must be
provided by a reverse proxy in front of it (Cloudflare Tunnel, Caddy, Traefik,
nginx...). This is mandatory: the session cookie is `Secure` outside development
and is not sent over HTTP.

## Variables to set

- Do not set `ORIGIN`: with two hosts, adapter-node would pin every request to
  that single origin and the tracking host would return 404 on `/t/...`. Set
  `HOST_HEADER=x-forwarded-host` and `PROTOCOL_HEADER=x-forwarded-proto` instead
  (adapter-node options), so the origin is derived per request. The reverse
  proxy must forward the original `Host` / these headers (Caddy, nginx, Traefik
  and Cloudflare do by default).
- `DASHBOARD_HOST` / `TRACKING_HOST`: two distinct host names, for example
  `redfish.example.org` and `go.example.org`. The proxy routes both to the same
  app and must forward the original `Host` header. See
  [csp-hosts.md](csp-hosts.md).
- `ADDRESS_HEADER` (and `XFF_DEPTH`; both are adapter-node options): see below.

## Client IP: required

Rate limiting on login and tracking relies on the client IP
(`getClientAddress()`). Behind a proxy, adapter-node returns the proxy IP unless
`ADDRESS_HEADER` is set: all clients then share one counter, and a single client
can lock everyone out of the login. In production, the app logs a warning at
startup if the variable is missing.

The limiter is in memory: counters are per process and reset on restart, so
running several instances multiplies the budget. Every `/t/*` route shares one
per-IP budget (1200 requests/minute, because a whole company often shares one address), plus 60
requests/minute per address and link. The open pixel still returns its image when
limited, but records nothing. Tracking also stores at most one event per
recipient, event type and automated/human class, so a leaked token cannot grow
the database.

Only use a header that the proxy overwrites or sets itself, and never expose the
app directly: otherwise a client could forge its IP.

### Cloudflare Tunnel (main example)

`cloudflared` adds `CF-Connecting-IP`, which the client cannot forge.

```sh
# .env
HOST_HEADER=x-forwarded-host
PROTOCOL_HEADER=x-forwarded-proto
ADDRESS_HEADER=CF-Connecting-IP
```

```yaml
# cloudflared config.yml (cloudflared runs on the same Docker network as `web`)
ingress:
  - hostname: redfish.example.org
    service: http://web:3000
  - hostname: go.example.org
    service: http://web:3000
  - service: http_status:404
```

### Other proxies

Caddy and Traefik set `X-Forwarded-For`. With a single proxy in front of the app:

```sh
ADDRESS_HEADER=X-Forwarded-For
XFF_DEPTH=1   # number of trusted proxies; 2 if a CDN sits in front of the proxy
```

```
# Caddyfile
redfish.example.org, go.example.org {
	reverse_proxy web:3000
}
```

Traefik: `X-Forwarded-For` is added by default; do not enable
`forwardedHeaders.insecure` on the public entrypoint. Nginx: `proxy_set_header Host
$host;`, `proxy_set_header X-Forwarded-Host $host;`, `proxy_set_header X-Forwarded-Proto $scheme;`
and `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`. The proxy must overwrite
`X-Forwarded-Host`: a client that could set it would bypass host isolation.

Do not log request bodies or `Cookie`/`Authorization` headers.

## Sending mail

To send without a third-party relay, see [self-hosted-sending.md](self-hosted-sending.md): an optional send-only mail container, started with `docker compose --profile mail up -d`.
