# Viktor Zhokhov — vikbite.eu

Detailed project documentation in Russian: [Nuxt project guide](docs/NUXT_PROJECT_GUIDE_RU.md). Covers SSR, Pinia, SQLite, content publishing, authentication, PDF, caching and deployment.

Nuxt 4 application for the multilingual portfolio and private content admin. The app uses Vue 3, Pinia, Nitro on Node.js 24, and SQLite. Published CV content, portfolio pages, recommendations, assets and admin sessions are read from or stored in SQLite.

## CV sources

The initial CV seed is maintained in `cv/V4_EN.md`, `cv/V4_RU.md` and `cv/V4_ES.md`. The admin editor stores the published multilingual document and revisions in SQLite; the Markdown files seed a fresh database only.

## Local development

Use Node.js 24 and pnpm 9.10. From the repository root:

```powershell
pnpm install
pnpm dev
```

The local database is `data/vikbite.sqlite` unless `DATABASE_PATH` is set. In development, the OTP code is written to the server log. Production mail, origin and authentication secrets are configured through environment variables; never commit `.env`.

## Container

`Dockerfile` builds the Nuxt application into Nitro's `.output` and runs it with the Node server preset. It includes the three CV seed files and DejaVu Sans fonts for direct PDF generation. `compose.yml` preserves the internal `vikbite-web:4321` alias and `/data` SQLite volume used by Caddy and the existing server layout.

Build from the repository root:

```powershell
docker build -f Dockerfile -t vikbite-nuxt .
```

## Manual GitHub Actions workflow

The `Deploy vikbite.eu (Nuxt SSR)` workflow is manual (`workflow_dispatch`). It builds `Dockerfile`, publishes an immutable `sha-<commit>` image to GHCR and calls the existing server wrapper with `web sha-<commit>`. A production switch requires the server-side allowlist/deploy target to be configured for the Nuxt Compose service and health check first. That server-side prerequisite is not managed by this repository workflow. A normal push does not deploy the site.

The workflow uses secrets and variables from the GitHub `production` Environment, including `VIKBITE_SSH_PRIVATE_KEY`, and pinned host keys in `deploy/known_hosts`. The repository includes the restricted server wrapper and deployment script in `deploy/`; these are installed on the VPS separately from the container build.
