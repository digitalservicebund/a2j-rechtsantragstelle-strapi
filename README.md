# 🚀 Getting started with Strapi

## Requirement

- Node 24

## Quickstart

1. Copy `.env.example` to `.env`
2. Build and start the application's containers

```bash
cp .env.example .env
docker compose up -d // or docker compose up strapiDB -d
```

With Node and Postgres installed, then install dependencies and create admin panel:

```sh
npm install
npm run build
```

1. Visit http://localhost:1337/admin/
2. Under Settings > Internationalization: Add `German (de)` & set it as default
3. Under Settings > API Tokens: Add new token (access key), set the token type to **read-only** and copy it to the `.env` of the A2J webapp

### Troubleshooting

- If you get an error like `ECONNREFUSED 172.**.*.*:5431` on Mac, this is a [known issue](https://github.com/docker/compose/issues/4783#issuecomment-301778969). Just remove the port binding to 5431 from docker-compose.yaml,

```
example#1
  ports:
    - '5432:5432'

example#2
 # Remove or comment out the ports section if not needed
 # ports:
 #   - "5431:5432"
```

## Strapi CLI

Strapi comes with a fully featured [Command Line Interface](https://docs.strapi.io/dev-docs/cli) (CLI)

```bash
# Start strapi instance
npm run start

# Build admin panel
npm run build

# Start strapi instance with autoreload & content builder enabled
npm run develop
```

## Sync with remote instance

Replaces all local data with a copy of remote instance

### Note

- Requires both strapi instances to be of the same version
- **Deletes all local data!**

### Steps

1. Create a `Pull` transfer token on the [remote instance](https://a2j-strapi.staging.tech.digitalservice.dev/admin/settings/transfer-tokens) and add to 1pw (you will need to paste it in the next step)
2. Run `npm run transfer`

## Data migrations

**Be careful. Test with local dump first before committing.**

[docs](https://docs.strapi.io/dev-docs/database-migrations)

- read the (short) docs!
- run **once** on Strapi server start-up (or reload when using `npm run develop`)
- migration files are run in alphabetical order (use time stamps in front)
- **no revert** possible
- only(?) use for data migration, not for changing database structure (do this in the schemas instead)
- you might not want to run a migration in unit tests -> check for `process.env.NODE_ENV === "test"` and return early

## Form Pages migration

Copies FormFlowPage, VorabCheckPage and ResultPage into Form Pages (`api::flow-page.flow-page`). Pages shared by several flows get one copy per flow. Publish state, locales, dynamic zones and relations are kept.

**Do not run "Migrate" on Strapi staging before the switch-over.** The copies would go stale while editors keep working in the old collections. "Precheck" writes nothing and is safe everywhere.

To test it against real data locally:

1. Get a fresh copy of Strapi staging with `npm run transfer` (see above)
2. Start Strapi with `npm run develop` and log in as a super admin
3. Open "Form Pages migration" in the main menu
4. Click "Precheck" and look at the report: duplicate flow and step pairs and empty required fields without a default lead to errors
5. Click "Migrate". It deletes all Form Pages first, so you can run it again at any time. It refuses to run once a Form Page was changed after the last migration, so edits made after the switch-over are never lost.
6. Wait for the report. If Strapi restarts during a run, Form Pages stay half filled. The next report warns about it and Migrate runs again without the check from step 5.

The same runs without the admin page: `POST /flow-page-migration/run[?precheck=true]` with a super admin's token.
