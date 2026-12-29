# Changelog

Format based on Keep a Changelog. Versions follow `0.MINOR.PATCH` until 1.0.

## [0.8.1] - 2026-12-29

### Fixed

- The release build no longer times out: the app image is built for amd64 only, instead of also building an emulated arm64 image that could not finish. The 0.8.0 app image was never published for this reason; use 0.8.1.

## [0.8.0] - 2026-12-29

### Added

- The signed agreement (PDF, 5 MB) can be attached to the authorization of a campaign. Its SHA-256 is written to the audit log. The pre-launch check warns when none is attached.
- Results per person are off by default. They must be allowed when the campaign is created, cannot be allowed afterwards, and each consultation or export is written to the audit log. Existing campaigns keep their current behaviour.
- The retention period can be set per client, from 30 to 1095 days.
- CSV import accepts semicolons, tabs, Windows-1252 files, French and German column names, and the user export of Microsoft Entra.
- The pre-launch check lists the recipient domains and warns about private mailboxes.
- Documentation for campaigns on a Microsoft 365 tenant.

### Changed

- A person who clicked and then reported now shows both in the detailed results, instead of the report only.
- The tracking limit is 1200 requests per minute and address (was 60), so that a company behind one address is counted in full.
- Repeated login attempts from strangers no longer lock an account after 5 tries: the limit stays at 5 per address and is now 50 per account.

### Fixed

- The same email could be sent twice after the worker was stopped or restarted mid-send, or when a second worker ran: a recipient is now reserved before sending and never sent twice.
- A malformed address in an imported list (for example `a,b@c.ch`) could reach the wrong person; such addresses are now refused on import.
- Editing a person after a campaign no longer reassigns their results to someone else: identifying fields are locked once the person is in a campaign.
- Security scanners counted as human clicks or opens: a tracking hit with no known send time, and page events right after an automated click, are now counted as automated. The dashboard and the clients page use the human figures, like the report.
- A manual report is recorded only for people who were actually sent the message.
- Working hours are respected even after a worker stop or a retry: a send that would fall outside the window (for example at night, once overdue jobs all become due at once) is moved to the next working slot instead of going out.
- Scheduling a campaign for a date already in the past is refused.
- Retention no longer empties the list of a draft or scheduled campaign before it is launched, nor anonymises its people.
- Importing a scenario under an existing key no longer overwrites it silently: the operator must confirm the replacement, and a scenario used by a campaign that is sending cannot be replaced.
- Importing a large list (several thousand rows) no longer fails with "too many SQL variables": rows are inserted in batches.
- Accented characters, curly quotes and the euro sign are kept in the attached PDF instead of being replaced with question marks.
- Deleting a campaign no longer destroys the signed agreement attached to it: the deletion is refused while a signed mandate is present, and a mandate can be removed on its own (a deliberate, audited action) when a campaign must really be deleted.
- Cancelling a confirmation dialog no longer carries out the deletion or anonymisation anyway.
- Saving the client settings or a paused campaign a second time no longer wipes the contact, notes or sending pace.
- A blocking pre-launch error is shown in red, not green.
- The error pages and the second login step are styled; recipient pages (/t) stay neutral and unbranded.
- The quick setup of the README did not start.
- Opening a message in Outlook or Gmail was counted as a security scanner.
- The dashboard style no longer applies to the pages recipients see (unreadable white titles, lists without bullets), and the redfish icon is gone from them.
- `HEAD` requests on tracked links were recorded as clicks or reports. A gateway that follows every link at once is now counted as automated.
- An email could still be attempted to a person erased after the launch, or sent twice after a worker interruption.
- Resuming a campaign checks that the authorization covers all remaining sends.
- The daily retention job continues after a failure, and covers campaigns left paused. A paused campaign can be closed.

### Security

- Landing and awareness pages are cleaned each time they are served: an imported scenario can no longer run a script, name a field or send what is typed elsewhere.
- Changing the server, port or user of a sending profile requires the password again.
- Erasing a person also clears the delivery error and replaces the tracking token. Existing anonymized rows are cleaned by the migration.
- Email addresses no longer appear in delivery errors or worker logs.
- HTML attachments cannot contain scripts, and attachment names must end in `.html` or `.pdf`.
- The simulated page of a closed campaign is no longer served.
- The Litestream container no longer receives the other secrets of `.env`.

## [0.7.0] - 2026-11-26

### Added

- A scenario can now redirect its targets to an arbitrary URL after a click or a form submission, instead of showing the awareness page. This is for engagements where the debrief is given collectively afterwards, so that colleagues who talk to each other are not tipped off mid-campaign. The click and the submission are still recorded, but no awareness view is logged in redirect mode. The redirect URL must be an absolute http(s) address.
- Booby-trapped attachments: a scenario can carry an attachment to see who opens it without thinking. An HTML attachment reports who opened it (new `attachment_opened` activity, which implies the e-mail itself was opened); a PDF attachment carries a tracked link and measures who clicked inside it. Attachments never capture any entered data. The open rate of an HTML attachment is a lower bound, since some clients warn on or strip HTML attachments.
- QR code in the phishing e-mail (« quishing »): a scenario can embed, via `{{qrCode}}`, a QR code that encodes the tracked link; scanning it is counted as a click. The code is sent as an inline PNG (Content-ID) for broad e-mail-client compatibility.

## [0.6.0] - 2026-11-26

### Changed

- New application shell, aligned with the other selfhostr apps: a sidebar on the left (foldable to an icon rail with Ctrl B / ⌘B, remembered), the active client switcher at its top, Documentation and GitHub links and the account menu at its foot, and a top bar with a breadcrumb. On phones and tablets the same sidebar opens as a drawer.
- Fewer menu entries: related pages are grouped under one entry with tabs (Destinataires: Listes and Données personnelles (RGPD); Profils d'envoi: Profils and Délivrabilité; Utilisateurs: Utilisateurs and Journal d'audit).
- Every page now uses the full width of the window, with the same header (title, one-sentence summary, actions on the right) and a single type scale: labels are no longer set in uppercase monospace, buttons and fields share the same heights, missing values read « — ».
- Pages reorganised for clarity: campaign creation and campaign detail in two columns with the main action at the top, sending profiles as aligned rows with the new-profile form on demand, deliverability checks with status chips, users as a table with the 2FA status, fully clickable table rows.
- The browser tab now shows the page name and « redfish ».

## [0.5.2] - 2026-11-24

### Added

- An imported scenario can now be edited in place (« Modifier ») from its page: the same form as creation, prefilled, with the same security validation. The key cannot be changed and shipped (builtin) scenarios stay read-only. A note reminds that editing affects not-yet-sent e-mails of running campaigns, not already-recorded reports. Audit: `scenario.update`.

## [0.5.1] - 2026-11-24

### Added

- The scenario editor, the sending-profile form and the campaign pre-launch checks now state clearly where the displayed sender name comes from and which one applies; the preflight shows the exact sender (« name » <address>) that recipients will see.

### Changed

- A scenario's sender name (« Nom d'expéditeur ») now applies to the sent e-mail, taking precedence over the sending profile's name for that scenario; the sender address still always comes from the profile (so SPF/DKIM/DMARC stay aligned). Previously the scenario name only affected the preview.

## [0.5.0] - 2026-11-24

### Added

- The campaign report and the client dashboard now explain the open rate: it is a lower bound because open tracking relies on a pixel that Outlook/Office 365 block by default, and a click is counted as an open.

### Changed

- The per-recipient breakdown on a campaign report now reflects human activity only: an automated scan (spam/security filter) no longer advances a recipient's stage, matching the funnel counts.
- Campaign metrics are now a monotonic funnel: an open is inferred from any deeper action (click, page interaction, form submission or awareness view), so « Taux d'ouverture » is always at least the click rate and no longer reads 0 % when a recipient clicked but their mail client blocked the open pixel. The per-client dashboard, the campaign report and the trends chart all reflect it. Reporting the e-mail does not imply an open.

## [0.4.0] - 2026-11-24

### Added

- Interactive `install.sh` for production VPS installs: preflight checks, secret key generation, guided `.env` creation (host isolation, reverse-proxy headers, client IP header, optional mail module), image pull and start, health wait and first operator creation. Re-runnable; an existing `.env` is only replaced after confirmation, with a backup.

### Changed

- The `install.sh` preflight now offers to install missing prerequisites automatically (curl, openssl, Docker via get.docker.com and the Compose v2 plugin) after confirmation, instead of failing. Needs root or `sudo`; falls back to the manual instructions otherwise.
- `install.sh` now makes `./data` (and the files directly in it, never `./data/mail`) owned by uid 1000 before starting the stack, so the non-root containers can create the SQLite database when the installer runs as root (fixes `SQLITE_CANTOPEN` and an unhealthy `web`).
- `install.sh` now creates the first account with the `superadmin` role instead of `operator`, so it can reach the Administration pages.
- `install.sh` reverse proxy prompt now names Caddy, nginx, Traefik and Cloudflare Tunnel, and the client IP header defaults to `X-Forwarded-For` (use `CF-Connecting-IP` behind Cloudflare), so recipient IPs are no longer all seen as `127.0.0.1`.

### Fixed

- Two-host deployment behind a reverse proxy now works end to end. Shared paths (`/health`, framework assets, favicon) are served on any `Host`, so the container health check (which hits `127.0.0.1`) no longer gets a 404 and `web` stays healthy. The installer no longer sets `ORIGIN`: with host isolation a single fixed origin made adapter-node resolve every request to the dashboard host, so tracking links returned « Not found » on the tracking host. Behind a proxy the installer now sets `HOST_HEADER`/`PROTOCOL_HEADER`, and the deliverability preflight accepts `HOST_HEADER` as an alternative to `ORIGIN`.

### Security

- The production Compose file now publishes the `web` service on `127.0.0.1:3000` only, instead of all interfaces, so the dashboard is no longer reachable in clear HTTP on the host's public IP when it sits behind a reverse proxy. A proxy on another host overrides the bind and filters at the firewall.

## [0.3.2] - 2026-11-23

### Security

- In production, startup now fails unless both `DASHBOARD_HOST` and `TRACKING_HOST` are set, so host isolation can no longer be silently disabled by omitting them. Development (both unset) is unchanged.
- Every response, including the unknown-host 404, now carries `Referrer-Policy: strict-origin-when-cross-origin` (tracking tokens live in the `/t/...` URL: this sends only the origin, never the path, to another origin, so the token never leaks via `Referer`) and `X-Content-Type-Options: nosniff`. `no-referrer` is avoided because it makes browsers send `Origin: null` on native form submissions, which breaks adapter-node's CSRF protection.

## [0.3.1] - 2026-11-22

### Changed

- The mail module source files (`src/lib/server/mail/module.ts`, `mailer.ts`) now state the authorized-use context in their header: send-only locked-down SMTP, defensive use only, written agreement required, no credential captured. No behavior change.

## [0.3.0] - 2026-11-22

### Added

- Optional self-hosted sending module: a hardened, send-only OpenSMTPD container (compose profile `mail`, off by default) with authenticated STARTTLS submission on the internal Docker network only, no open relay and DKIM signing for one domain, published and signed as `ghcr.io/selfhostr/redfish-mail`. redfish trusts the module's own CA in addition to the default roots (certificate verification stays on for every profile). See `docs/self-hosted-sending.md`.
- Superadmin « Délivrabilité » page (`/deliverability`, Administration menu): per sending domain, checks SPF, DKIM, DMARC (two records of either kind is a failure) and, for the mail module, PTR/FCrDNS, outbound port 25 and the Spamhaus/SpamCop blocklists (Spamhaus `127.255.255.x` answers are reported as not verifiable, never as listed). Shows the exact DNS records to publish, the steps to enable the module, and a one-click « Créer le profil d'envoi du module ». The sending-profile form warns when a profile on host `mail` sends from another domain. Audit: `deliverability.create_module_profile`.
- An existing sending profile can be edited from `/sending-profiles` (« Modifier »): name, SMTP host, port, user, sender name and address. The password field is empty by default and never shows the stored one; leaving it empty keeps the current password, filling it replaces it. Same access rules as creation (global profiles are superadmin-only, client profiles need access to that client). Audit: `sending_profile.update` (changed field names only).
- A running campaign can be paused, adjusted and resumed. « Mettre en pause » stops the worker (the queued and retrying send jobs are removed) without touching already-sent or pending recipients. While paused, a limited set of fields can be edited — tracking domain, awareness message and sending pace (spread / working hours) — but not the scenario, sending profile or target list. Editing the tracking domain only affects recipients not yet sent; the page shows how many already-sent recipients keep the old domain. « Reprendre » puts the campaign back to sending and re-plans the still-pending recipients from the resume moment, so a staggered campaign spreads again from then. Automatic closing and the observation window keep working (counted from the last planned or actual send). Audit: `campaign.pause`, `campaign.resume`, `campaign.edit` (changed field names only).
- Users can change their login e-mail address from `/account` (current password required, no confirmation e-mail). Other sessions are closed; the audit log records `account.email_change` without the addresses. This lets the default `admin@redfish.local` account receive sending-profile test e-mails.
- Scenario deletion (superadmin): a scenario used by no campaign is deleted; one used by campaigns is archived instead, hidden from the scenario list and the campaign picker but kept in existing campaigns and reports. Archived scenarios can be shown and restored from the scenario list.
- Recipient lists can be deleted from « Destinataires » and from the list page, after an inline confirmation. A list used by no campaign is deleted with its recipients; one used by campaigns is archived instead (hidden from the page and the campaign picker, kept in existing campaigns and reports; new campaigns cannot use it). Archived lists can be shown and restored. Lists can also be renamed. The creation form is clearer (« Nom de la liste », recipients are added afterwards) and gently warns when the name looks like an e-mail address. Audit: `list.delete`, `list.archive`, `list.restore`, `list.rename`.

### Changed

- Authorization errors on campaign creation and on « Ajouter l'autorisation » are now reported per field (« Date de fin invalide. », « Nom de l'approbateur requis. », end before start, …) instead of one generic message. The date fields are limited to years 2000-9999.
- A send that fails is now visible from the first failed attempt: the campaign page lists « envois en cours de réessai » with the last (sanitized) error and the attempt count, while the job keeps retrying. Recipients only move to « envois en échec » once all attempts are exhausted, and a later success clears the error.
- Switching client from the top bar always lands on the new client's dashboard. The dashboard is titled with the client's name and shows its contact, timezone and language with a « Paramètres » button. « Premiers pas » starts with « Compléter les paramètres du client » (done once a contact is set), before the recipient list, the sending profile and the first campaign. Creating a client lands on its settings page, with a « Continuer vers le tableau de bord » button.
- The clients page (`/tenants`) is now a pure overview: a table comparing clients (language, campaigns, recipients, click rate, last campaign) with a link to each client's settings. It no longer offers switching client, which is done from the top-bar switcher only; « Clients » leaves the Administration menu and « Gérer les clients » in the switcher leads there.
- Navigation: the client switcher comes first in the bar (active client, other clients, « Paramètres de ce client », « Gérer les clients »), followed only by the active client's screens (Tableau de bord, Campagnes, Destinataires, Profils d'envoi). Global screens move to an « Administration » menu (Clients, Scénarios, and for superadmins Utilisateurs and Journal d'audit), next to the account menu. The mobile menu has the same structure.
- The client page tabs are gone. `/tenants/[id]` is now « Paramètres du client » (identity, contact, timezone, deletion) and no longer requires switching to that client; switching is done with the switcher or « Travailler sur ce client ». The dashboard shows the « Premiers pas » checklist until the client has a list, a sending profile and a campaign, and invites to create a first client when there is none.
- « Listes » is renamed « Destinataires » in the interface; « Données personnelles (RGPD) » is reached from that page.

## [0.2.0] - 2026-11-22

### Added

- Report tracking: `{{reportUrl}}` placeholder with a `/t/r` thank-you page, and manual entry of reports from pasted e-mail addresses.
- Person data rights: edit, delete, anonymise and export one person's data, and retention of targets never used in a campaign.
- Per-client timezone for scheduling, date display and CSV exports.
- Static demo (`npm run build:demo`): the real interface with recorded fictional data, served under `/demo/` without a server.
- Staggered sending: a campaign can spread its e-mails over 1 hour to 30 days in random recipient order, optionally only during working hours (weekdays, client timezone). The campaign page shows sent / planned, the next send and the end of the window; the observation period starts after the last planned send, and closing a campaign cancels the remaining sends.

### Fixed

- A mistyped five-figure year in an authorization date no longer produces a misleading « Autorisation requise » error: the invalid date is named precisely.

- Campaigns are completed automatically after the observation window (or manually); tracking, manual reports and send retries stop once completed.
- Permanently failed sends are marked failed with a redacted reason, excluded from rates and can be retried while the campaign is sending.
- Tracking routes share one per-IP rate limit and keep at most one event per recipient, type and automation class.

## [0.1.0] - 2026-11-21

First complete version.

### Added

- Multi-organisation platform on SvelteKit 3 and SQLite: organisations, sending profiles with SMTP secrets encrypted at rest, CSV target import, campaigns with scheduled launch.
- Job worker with a database-backed queue, SMTP sending of MJML e-mails, graceful shutdown on SIGTERM.
- Tracking of opens, clicks and reports through unique links, with detection of mail scanners and bots. No credential is captured.
- Bring-your-own scenarios: the platform ships no scenario; a superadmin creates one in-app (editor pre-filled with neutral, valid skeletons) or imports a JSON bundle, each stored in the database and rendered like a built-in one.
- Lists and sending profiles in the main navigation; list creation chains into CSV import, and campaign creation warns when the chosen list is empty.
- Per-campaign funnel report with print and PDF output.
- Hardening: rate limiting, strict CSP, host isolation between dashboard and tracking, strong secret key validation.
- Daily anonymisation of expired targets and optional Litestream backup.
- Docker: dev and production images, `HEALTHCHECK` on `/health`, `restart: unless-stopped`.
- Repository files: README, SECURITY, CONTRIBUTING, CODE_OF_CONDUCT, CODEOWNERS, Dependabot, CI (Prettier, svelte-check, Vitest, build, licences, CodeQL).
- Export and import of scenarios as self-contained JSON bundles, with zero-capture validation on import; imported scenarios live in the database and render like built-in ones.
- Account security: account page to change the password (other sessions are closed) and revoke active sessions; optional TOTP two-factor authentication with a server-rendered QR code, an encrypted secret and eight single-use recovery codes; rate-limited second login step.
- Audit log of sensitive actions (logins, account security, clients, scenarios, sending profiles, campaigns, targets), with a filterable, paginated read-only page for superadmins and its own retention period.
- Permanent deletion of a campaign (with its recipients, events, authorizations and queued jobs) and of a client and everything it owns, each guarded by typing the entity name and run in a single transaction.

- Editable client contact details (contact name, e-mail and phone).
- Live preview of scenarios in the editor, with inline errors and a placeholder toolbar.
- SMTP connection test and test e-mail for sending profiles.
- Worker heartbeat and a queue health warning when the worker is not running.
- Automatic database snapshot before pending migrations are applied.
- Pre-launch checks for campaigns, enforced again at launch.
- Per-target CSV export of results and a client progression (trends) chart.
- Signed multi-arch (amd64, arm64) image published to GHCR on each release, with SBOM and provenance, and a production Docker Compose file; verification steps in `docs/verify-image.md`.
- ESLint and Playwright end-to-end tests in CI.
- Documentation in English, with configuration, first-scenario and reverse proxy (client IP) guides.

### Changed

- The whole repository is formatted with Prettier (tabs, single quotes).
- Upgraded to SvelteKit 3 (`@sveltejs/kit` 3.4.0, `@sveltejs/adapter-node` 6.0.5): configuration moved from `svelte.config.js` into the `sveltekit()` Vite plugin and the `$lib` alias is declared explicitly.

### Fixed

- Migrations that recreate a table now run with foreign keys disabled, so upgrading a populated database no longer fails on a foreign-key constraint (e.g. 0003 dropping `scenarios`).

### Security

- The full user record is no longer exposed to the client; only the fields the interface needs are sent.
- Upgraded dependencies to patch advisories: `@sveltejs/kit` to 3.4.0 (open redirect, cache-control XSS, form-data DoS, and the bundled `cookie` out-of-bounds characters) and `csv-parse` to 7.0.3 (prototype pollution via the `columns` path).
