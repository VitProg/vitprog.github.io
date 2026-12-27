# Vikbite production deploy through GitHub Actions

## Release flow

The workflow `.github/workflows/deploy-vikbite-ssr.yml` is manual (`workflow_dispatch`); a normal push does not deploy. Select the commit and run **Deploy vikbite.eu (Nuxt SSR)** in GitHub Actions.

The workflow builds an immutable Docker image tagged with the commit SHA, pushes it to GHCR, and sends the image tag, current `compose.yml`, and production configuration to the server over pinned SSH. The server writes the environment file with mode `0600`, logs in to GHCR using the job-scoped token, starts the image, and waits for its health check. After a healthy start it switches Caddy to `vikbite-web:4321`. A failed health check or Caddy reload restores the previous app configuration and leaves the static site route in place.

## GitHub Environment

Configure these values in repository **Settings → Environments → production**. The workflow uses only this Environment for the Vikbite deploy.

Variables:

| Name | Value |
| --- | --- |
| `ADMIN_ALLOWED_EMAIL` | `vikbite@gmail.com` |
| `SITE_ORIGIN` | `https://vikbite.eu` |
| `SMTP_HOST` | `smtp.resend.com` |
| `SMTP_PORT` | `465` |
| `SMTP_USER` | `resend` |
| `MAIL_FROM` | A sender address on the verified `vikbite.eu` domain |

Secrets:

| Name | Purpose |
| --- | --- |
| `VIKBITE_SSH_PRIVATE_KEY` | Dedicated SSH key restricted to the deployment wrapper |
| `ADMIN_SESSION_SECRET` | Stable signing secret; keep unchanged to preserve sessions |
| `OTP_HASH_SECRET` | Stable OTP hashing secret |
| `SMTP_PASSWORD` | Resend API key used as the SMTP password |

The Resend sending domain must be verified before OTP email login can work. Never put these secrets in the repository, container image, workflow arguments, or Actions logs.

## Server data and persistence

- The first deployment creates `/opt/apps/vikbite/data` and mounts it at `/data` inside the container.
- SQLite lives at `/opt/apps/vikbite/data/vikbite.sqlite`; redeployments do not replace this directory.
- On an empty database, the app seeds the semantic CV from the three V4 Markdown files baked into the image.
- The server keeps the environment file at `/opt/apps/vikbite/.env` with mode `0600`.
- The temporary GHCR credential is used only for the pull and removed by Docker logout after the deployment.
- The SSH host key is pinned in `deploy/known_hosts`; the server key is restricted to `web sha-<40 lowercase hex>` and has no interactive shell or forwarding.

## First deployment and future releases

The first successful workflow run also changes the Caddy route from the current static directory to the Nuxt service. It keeps the static files as a fallback until the Nuxt container becomes healthy. Future releases use the same button and preserve the SQLite directory and session secrets.

The first run still depends on the production Environment being complete, the Vikbite SSH key being installed on the server, Caddy's existing `web` Docker network, and a valid Resend sender domain. The workflow does not run unit or end-to-end test suites.
