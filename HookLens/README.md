[![Live Demo](https://img.shields.io/badge/Live_Demo-HookLens-22c55e?style=for-the-badge)](https://hooklens-sf2q.onrender.com/)
# HookLens

**A webhook inbox for debugging test integrations.** Create a receiver, inspect a delivery, compare two JSON payloads, and simulate how a sender reacts to an HTTP error.

![HookLens inspecting a simulated payment event](docs/inspector.png)

A sender can receive an HTTP 500 even when the receiver stored the event. HookLens makes that distinction visible. It commits the event first, then returns the configured status with a receipt ID. The inspector can show both the first delivery and the retry.

[Deploy on Vercel and Render](docs/DEPLOY.md) · [API and examples](docs/API.md) · [Architecture](docs/ARCHITECTURE.md)

## Try it in a minute

Use Node.js 24.x and npm. From the folder containing this README, run the following in PowerShell or a terminal.

~~~sh
npm run setup
npm run demo
~~~

Open [the local playground](http://127.0.0.1:5173). This mode runs without MySQL or accounts. Demo data lives in this tab and resets on reload.

1. Open **Payment events** and compare `payment.captured` with `payment.authorized`.
2. Choose **Settings**, set the response to `500` and save.
3. Select **Send test** and simulate a delivery. The response and payload are both visible.
4. Switch the response back to `200`. Use **Retest** and edit one field. Check the differences and the Analytics page.

The demo uses sample data. A `demo://` address cannot receive external requests. Start the full application below to create real receiver URLs.

## What you can do

- Create a private workspace. Name, pause, resume, rotate and delete endpoints.
- Capture incoming requests from a test sender. Inspect selected headers, query parameters, normalized JSON or URL-encoded form fields and the configured response.
- Search by event name, request ID, method or status. Download an individual redacted record.
- Compare payloads by path. Retest a JSON payload on the same endpoint without forwarding source headers, query parameters or credentials.
- Track request volume, body sizes, methods and response codes. Switch between light and dark themes.

## Run the full app locally

Use MySQL 8.4 and a dedicated empty database. The application uses four InnoDB tables. Run this SQL once as an administrator in MySQL Workbench for a local installation. Replace the sample password first.

~~~sql
CREATE DATABASE hooklens CHARACTER SET utf8mb4;
CREATE USER 'hooklens'@'localhost' IDENTIFIED BY 'replace-with-a-unique-long-password';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, REFERENCES
ON hooklens.* TO 'hooklens'@'localhost';
~~~

1. Run `npm run setup` once in the repository root. It installs client and server dependencies from their lockfiles and builds the frontend.
2. Copy `server/.env.example` to `server/.env`. On Windows, use `Copy-Item server/.env.example server/.env`. On macOS or Linux, use `cp server/.env.example server/.env`.
3. Edit `server/.env` only. Enter your MySQL host, port, database name, username and password. The example assumes a local MySQL server. For a remote database, use a verified TLS connection.
4. Run these commands from the repository root.

~~~sh
npm run migrate
npm start
~~~

Open [HookLens](http://localhost:5001). Choose **Create account**. A new account gets a starter receiver. Select **Copy URL** and use synthetic events only. The local URL works on your computer. An external provider needs a publicly reachable HTTPS deployment.

If the frontend opens in demo mode, that is expected until you sign in. If `npm run demo` is still open, it runs on a different port and stays offline. Rebuild the frontend with `npm run build` after editing `client/src`.

## Send a real local delivery

With the full server running and your endpoint active, open a second PowerShell terminal. Paste the address from **Copy URL** when prompted.

~~~powershell
$url = Read-Host "Paste your HookLens endpoint URL"
$body = @{ event = "order.paid"; amount = 1200; currency = "INR" } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri $url -ContentType application/json -Body $body
~~~

The receiver defaults to HTTP 200. Watch the inspector update automatically or click Refresh. A deliberate mock error may make PowerShell report an HTTP error even though the request was saved.

## How it works

~~~mermaid
flowchart TD
    Sender["Test sender"] -->|HTTP| Receiver["Public /h/:slug"]
    Receiver --> Parse["Parse and mask fields"]
    Parse --> Write["Transaction and retention"]
    Write --> Store[("MySQL")]
    Web["React dashboard"] -->|Bearer session| API["Private management API"]
    API --> Check["Check owner"]
    Check --> Store
    Store -->|Revisions and history| Web
~~~

The public address accepts writes. Private APIs check both the session and the resource owner. Each capture locks its endpoint, inserts one event, trims older records and increments a revision in a single transaction. The visible dashboard checks for changes every six seconds. It loads the selected payload separately from the request list.

| Location | Responsibility |
| --- | --- |
| `client/src` | React components, browser state, API adapter, playground, JSON comparison and CSS |
| `client/build.js` | Creates static assets from local React packages and the public API origin |
| `server/routes` and `server/controllers` | HTTP routing, parsing and response handling |
| `server/services` | Registration, sessions, endpoint quotas and capture transactions |
| `server/models` | Parameterized MySQL operations and ownership checks |
| `server/database` | Schema and repeatable initial table creation |
| `server/middleware` and `server/utils` | Authentication, throttling, error responses, redaction and validation |

The only direct npm dependencies are React, React DOM, Express and the mysql2 driver. JavaScript, HTML and CSS run in the browser. Node provides crypto, tests and build scripts. No Docker, bundler, external messaging service or separate cache is required.

## Tests

~~~sh
npm test
~~~

This runs eight server unit tests and five client tests. To exercise eleven more tests over HTTP against a real MySQL instance, use a separate empty database whose name ends in `_test`.

1. Create a dedicated database and user as above, changing both names to `hooklens_test`.
2. Copy `server/.env.test.example` to `server/.env.test` and set test credentials. Run from a shell without exported production database variables.
3. Run `npm run test:mysql`. The integration suite creates tables and test accounts, checks redaction and ownership, sends concurrent requests, and verifies retention and deletion. It runs cleanup queries, so keep the test database isolated.

The included GitHub Actions workflow runs the build and database-independent tests. Integration tests run separately with your local MySQL test database.

## Deployment

| Component | Settings |
| --- | --- |
| Frontend | Vercel, root `client`, preset Other, build `npm run build`, output `dist` |
| API | Render Web Service, root `server`, build `npm ci --omit=dev`, start `npm run migrate && npm start` |
| Database | A separate hosted MySQL 8.4 database reachable from Render over TLS |

The [deployment guide](docs/DEPLOY.md) covers the initial deployment, cross-origin settings, verification and troubleshooting. A public demo can be launched on Vercel first by setting `DEMO_ONLY=true`.

## Privacy and operating limits

- **Use test data only.** Anyone who knows a receiver URL can submit events to it. Rotate a disclosed URL. The sender is unverified.
- The service masks common credential fields before storage. Arbitrary values, labels and allowed headers may still contain personal information. Do not send passwords, real payment details, production secrets or customer data.
- Payloads are limited to 64 KiB. Each workspace allows 10 endpoints. Each endpoint exposes its newest 100 captures for up to seven days. Expired rows disappear from reads immediately and are physically removed in scheduled batches while the server is running.
- JSON is parsed and normalized. Malformed JSON, unstructured text and binary data retain metadata only. Raw signature verification and exact byte replay are outside the scope of this project.
- This is a single-instance developer tool. Rate limits are process-local. There is no account recovery, email verification, production traffic guarantee or arbitrary outbound forwarding.

## More screenshots

<details>
<summary>Compare two deliveries</summary>

![Changes between authorized and captured payment events](docs/comparison.png)

</details>

<details>
<summary>Review the retained request activity</summary>

![HookLens analytics for sample requests](docs/analytics.png)

</details>
