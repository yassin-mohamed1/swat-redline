# S.W.A.T. REDLINE

Secure staff command portal for S.W.A.T. REDLINE.

## Production architecture

- Hosting and API runtime: Cloudflare Worker `swat-redline`
- Production URL: `https://swat-redline.swat-redline.workers.dev`
- Worker entry: `cloudflare/worker.js`
- Portal UI: `index.html`, embedded into `cloudflare/index-html-source.js`
- Bot command-center UI: `bot-command-center.html` and `bot-command-center-app.js`, embedded into `cloudflare/welcome-app-source.js`
- Shared database and media: Supabase Postgres and Storage
- Identity and messaging: Discord OAuth and Discord Bot API
- Scheduled jobs: Supabase `pg_cron` + `pg_net`, calling the Cloudflare Worker URL

## Cloudflare Worker secrets

Keep these values in Cloudflare Worker secrets. Never commit them or expose them to browser code.

### Discord and access
- `DISCORD_CLIENT_ID`
- `DISCORD_CLIENT_SECRET`
- `DISCORD_GUILD_ID`
- `DISCORD_ROLE_ID`
- `DISCORD_OWNER_ID`
- `SESSION_SECRET`
- `DISCORD_BOT_TOKEN`
- `DISCORD_BOT_ROLE_ID`
- `DISCORD_WEBSITE_ADMIN_ROLE_ID`
- `DISCORD_NOTIFICATION_CHANNEL_ID`
- `DISCORD_NOTIFICATION_ROLE_ID`
- `DISCORD_NOTIFICATIONS_BROADCAST_ENABLED`
- `DISCORD_ANNOUNCEMENT_CHANNEL_ID`
- `DISCORD_SITE_NOTICES_CHANNEL_ID`
- `DISCORD_WARNING_MANAGER_ROLE_ID`
- `DISCORD_WARNING_ROLE_1_ID`
- `DISCORD_WARNING_ROLE_2_ID`
- `DISCORD_WARNINGS_CHANNEL_ID`
- `LEAVE_REQUEST_CHANNEL_ID`

### Supabase and scheduler
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `ANNOUNCEMENT_SYNC_SECRET`
- `SWAT_GITHUB_TOKEN` — optional owner-only Code Center token with repository Contents read/write access
- `SITE_URL` — `https://swat-redline.swat-redline.workers.dev`

The OAuth callback is constructed from `SITE_URL` as `/api/auth/discord`. Register `https://swat-redline.swat-redline.workers.dev/api/auth/discord` in the Discord Developer Portal OAuth2 Redirects list.

## Local validation

Use Node.js 24 or newer:

```bash
node scripts/prepare-cloudflare-assets.mjs
node scripts/validate-source.mjs
node --test tests/*.test.mjs
node --test bot/*.test.mjs
```

The source validator checks API, library, Worker, and portal inline JavaScript syntax; embedded HTML assets; Wrangler settings; and migration version uniqueness.

## Deploying to Cloudflare

The root `wrangler.toml` points Wrangler at `cloudflare/worker.js` and keeps `ASSETS` bound to the generated `public/` directory. Static assets are prepared by `scripts/prepare-cloudflare-assets.mjs`. The unit card template is retrieved from the existing Cloudflare asset URL and validated as PNG; the script deliberately stops instead of substituting the welcome banner if the original file is unavailable.

GitHub Actions workflow `.github/workflows/cloudflare-deploy.yml` deploys from `main` after validation. Add a repository Actions secret named `CLOUDFLARE_API_TOKEN` with Workers Scripts Write / deployment permissions. The account ID is configured in `wrangler.toml`; it is an identifier, not an API secret.

Do not deploy a single Worker file by itself. The Worker imports the API and library modules and includes embedded portal sources. Always deploy the complete project using Wrangler.

## Data and security

- Browser requests use same-origin `/api/*` routes only.
- Supabase service-role key, Discord bot token, Discord client secret, and session secret stay server-side.
- Portal state uses optimistic version checks and preserves unknown state keys.
- Server-side audit logging remains separate from browser-submitted state.
- Disciplinary records use the existing database RPCs and role synchronization.
- The warning-expiry scheduler authenticates with `ANNOUNCEMENT_SYNC_SECRET` when a dedicated `CRON_SECRET` is not configured.
- Warning-expiry cron remains disabled until the combined expiry/automatic-attendance action is reviewed and approved. Do not enable it blindly.

## Required release checks

1. Confirm the Discord OAuth callback above is registered and `SITE_URL` matches the Worker origin.
2. Confirm Supabase cron URLs point to the Cloudflare Worker.
3. Run source validation and the full test suite.
4. Test Discord login, logout with pending changes, a shared-state save, a harmless notification, and a read-only warnings page.
5. Verify role updates and all disciplinary actions only in a controlled test case before allowing real administrative actions.

Static tests do not replace a controlled live Discord and browser test.
