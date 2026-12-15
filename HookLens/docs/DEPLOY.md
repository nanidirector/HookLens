# Deploy HookLens

The three parts are a static React site on Vercel, an Express API on Render and a hosted MySQL database. The public site starts with a browser-only demo. Users who sign in get their own live workspace. Hosting prices and free-tier limits depend on the provider.

## 1. Push the project to a new GitHub repository

Extract the archive and open the **HookLens folder** in VS Code. You should see `client`, `server`, `docs` and `package.json` at the same level. Keep the old MongoDB project outside this repository. Revoke any credentials that were previously exposed.

Create an empty GitHub repository. Run these PowerShell commands in the HookLens root.

~~~powershell
npm run setup
npm test
git init -b main
git add .
git diff --cached --name-only
~~~

Review the staged paths. Only `.env.example` and `.env.test.example` should appear as environment files. Keep passwords, private keys, real captures, node_modules and generated dist files out of Git. If a secret was previously committed, ignoring the file later does not revoke it.

~~~powershell
git commit -m "Build HookLens webhook inspector with private MySQL workspaces"
$remote = Read-Host "Paste the HTTPS URL of your empty GitHub repository"
git remote add origin $remote
git push -u origin main
~~~

## 2. Get the frontend URL first

In Vercel, import this GitHub repository. Use these project settings.

| Field | Value |
| --- | --- |
| Root directory | `client` |
| Framework preset | Other |
| Node.js | 24.x |
| Install command | `npm ci` |
| Build command | `npm run build` |
| Output directory | `dist` |
| Environment variable | `DEMO_ONLY=true` for this first deployment |

Deploy and copy the **production** site origin. Use the URL without an ending slash, path or query, such as `https://your-project.vercel.app`. Check the production site in a signed-out private window. Review Vercel deployment protection if visitors are asked to log in to Vercel. Keep preview builds separate from the public production address.

The demo is now usable. It resets on reload and never calls the API. Continue with the next steps to enable private accounts and real incoming deliveries.

## 3. Prepare hosted MySQL

Provision MySQL 8.4 with TLS through your preferred host. Render cannot reach MySQL at `localhost` on your laptop. Use the provider's DNS hostname, MySQL port, database name and dedicated database user. The API uses up to five pool connections per instance.

Use an empty database and an account with SELECT, INSERT, UPDATE, DELETE, CREATE and REFERENCES on this schema only. When your provider requires its own CA certificate, obtain the public CA bundle from that provider. Never upload a client private key as DB_CA. If your provider requires mutual TLS, extend the connection configuration before deploying.

For an IP allowlist, add the outbound ranges shown under **Connect → Outbound** on your Render service. Those ranges can be shared. Keep TLS, strong database credentials and least-privilege permissions in place. You may need to create the service first and restart it after applying the network rule.

## 4. Deploy the backend on Render

Create a **Web Service** from the same repository. Use the manual settings below or import the root `render.yaml` as a Blueprint. Choose one approach to avoid creating duplicate services. The Blueprint specifies the free plan. Choose an appropriate instance for your latency and uptime needs.

| Field | Value |
| --- | --- |
| Runtime | Node |
| Root directory | `server` |
| Build command | `npm ci --omit=dev` |
| Start command | `npm run migrate && npm start` |
| Health check path | `/api/health` |

Set these variables in Render's environment settings. The example domains are illustrative. Supply the actual values, without surrounding quotes.

| Variable | Value |
| --- | --- |
| `NODE_ENV` | `production` |
| `NODE_VERSION` | `24` |
| `APP_ORIGIN` | Exact HTTPS origin of the Vercel production site from step 2 |
| `DB_HOST` | Hosted MySQL DNS hostname only |
| `DB_PORT` | Provider's port number, often `3306` |
| `DB_USER` | Application's database user |
| `DB_PASSWORD` | Database password |
| `DB_NAME` | Database name |
| `DB_SSL` | `true` |
| `DB_CA` | Optional provider CA PEM. Use actual newlines or literal `\n` separators. Add manually if using the Blueprint. |
| `TRUST_PROXY` | `1` for a verified one-hop reverse proxy. Check the forwarded address chain before changing the proxy configuration. |

Render provides `PORT`. The process listens on `0.0.0.0` in production. Production startup rejects a missing database password, disabled TLS or a missing or invalid frontend origin. Hostname and certificate verification remain enabled.

Wait for Render to report a healthy deployment. Open `https://YOUR-SERVICE.onrender.com/api/health` using your actual service name. A successful response contains `success: true`. Visiting the bare backend address may return a JSON 404. The dashboard belongs on Vercel.

The startup migration only creates missing tables. It does not upgrade an incompatible existing schema. For a runtime account without CREATE privileges, run the schema once using a separate migration identity and change the Render start command to `npm start`.

## 5. Enable live accounts

On Vercel, change the **Production** environment variables.

- Set `API_ORIGIN` to the HTTPS origin of the Render web service, such as `https://your-service.onrender.com`. Omit `/api` and any trailing path.
- Remove `DEMO_ONLY` or change it to `false`.
- Redeploy the production build. Environment variables enter the static frontend during the build.

Never put MySQL credentials on Vercel. When the production frontend domain changes, also update `APP_ORIGIN` on Render. Only that exact browser origin receives permission to read cross-origin responses. Server-to-server test senders can still submit events.

## 6. Verify the public site

1. In a private browser window, open the production frontend. The sample inspector should load without asking for an account. Click **Compare** and check that two sample payloads differ.
2. Register a test account using a unique test password of 15 to 128 characters. Confirm that **My first endpoint** appears.
3. Copy the live receiver URL. It should begin with the Render origin and `/h/`. Click **Send test** and verify the response code, time and payload.
4. Send a separate PowerShell request using the README example. Keep the dashboard visible. Watch the inbox update. A sleeping instance may need a restart interval.
5. Change the mock status to 500. A new request should be saved and display a 500 result. Restore 200. Rotate the URL and check that the old URL returns 404.
6. Sign out and open the demo again. A separate account should see only its own endpoints. Delete any disposable test accounts when done. Share the Vercel URL with visitors and add it to the GitHub repository's About section.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| No sign-in button | Review `DEMO_ONLY` and redeploy the frontend. `npm run demo` is always offline. |
| Browser cannot reach the API | Visit `/api/health` directly. Match `API_ORIGIN` and `APP_ORIGIN` to their opposite services. Check TLS and preview domains. |
| Render deploy fails | Check database network access, port, TLS chain, user privileges and logs. Use the MySQL wire port. |
| Sender times out on first delivery | A free web service can spin down after inactivity. Use a provider test retry or an always-on instance when first-delivery latency matters. |
| URL becomes unavailable | A rotated, paused or deleted receiver returns 404. Copy the current address from the signed-in workspace. |
| Unexpected 401 or 429 | Sign in after expiry or wait for the rate window. Review proxy settings if unrelated users seem to share a limit. |
| Event stored with no visible body | Inspect the content type. Send uncompressed JSON or a URL-encoded form under the byte limit. |

## Operating the site

Monitor database storage, unusual registration volume and rate-limit responses. Keep tested backups, rotate exposed URLs and credentials, and review platform request logs for private paths. The in-process cleanup runs at startup and hourly while the service is running. The free service can sleep. Add a dedicated retention job if deletion deadlines must be guaranteed. Schedule compatible migrations before future releases and keep an earlier working commit available for rollback.

## Provider references

- [Vercel build configuration](https://vercel.com/docs/builds/configure-a-build) and [deployment protection](https://vercel.com/docs/deployment-protection)
- [Render web services](https://render.com/docs/web-services), [monorepo settings](https://render.com/docs/monorepo-support), [health checks](https://render.com/docs/health-checks) and [free instance limits](https://render.com/docs/free)
- [Render outbound IP addresses](https://render.com/docs/outbound-ip-addresses) and [Blueprint specification](https://render.com/docs/blueprint-spec)
- [MySQL account privileges](https://dev.mysql.com/doc/refman/8.4/en/grant.html)
