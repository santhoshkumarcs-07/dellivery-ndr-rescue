# Dellivery NDR Rescue

A TypeScript service for failed deliveries. Fastify serves the React dashboard, private customer chats and API. A worker polls the sandbox, sends reminders and verifies TMS writes. PostgreSQL stores encrypted customer content, credentials and outbox actions. The chat link must be shared privately with the intended customer.

[Live demo guide](docs/demo.md) · [Discovery](docs/discovery.md) · [Architecture](docs/architecture.md) · [Evaluation](docs/eval-report.md) · [Walkthrough](docs/walkthrough.md)

## Run locally

Install Node.js 24 and npm. From a fresh clone run

```sh
npm ci --include=dev
npm run check
npm test
npm run build
node provision.mjs
```

The last command creates a sandbox tenant and writes its key to .env. Skip it if .env already contains TMS_API_KEY. Create .env.demo with these settings and replace both placeholders with separate random secrets.

```dotenv
LOCAL_DEMO=true
PORT=3001
DATA_SECRET=replace_with_random_32_byte_hex_secret
ADMIN_PASSWORD=replace_with_random_password
ENABLE_EVAL_HOOKS=false
```

Generate each secret separately with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Keep DATA_SECRET stable for the lifetime of the database. The first startup creates the admin account. Subsequent starts preserve its original password.

Run `npm run demo` and sign in as admin at http://localhost:3001. The demo binds to loopback, uses OpenRouter when OPENROUTER_API_KEY is configured and otherwise uses an offline classifier and persists embedded PostgreSQL in .local-pg. It performs real sandbox writes. The initial import can take several minutes under the per-key rate limit. Use Add staff to create additional operator accounts.

## Deploy

Use a continuously running Node 24 service with a persistent PostgreSQL database. Copy .env.example into the host secret manager and provide TMS_API_KEY, DATA_SECRET, DATABASE_URL, ADMIN_PASSWORD and OPENROUTER_API_KEY. The database user needs permission to apply db/schema.sql at startup. Set PUBLIC_URL to the exact HTTPS origin, COOKIE_SECURE=true and LOCAL_DEMO=false. Confirm that the configured LLM_MODEL is available to the OpenRouter account. Remove ADMIN_PASSWORD from deployment settings after successful bootstrap.

Run `npm ci --include=dev`, `npm run build` and `npm start`, or build the container with `docker build -t dellivery-rescue .`. The runtime uses tsx from dev dependencies. Provide the environment through the hosting platform and route HTTPS to the configured PORT. Keep one replica running for polling and timers. Verify `GET /health` returns `{"ok":true}` and confirm the dashboard imports shipments. The health route checks database connectivity.

For webhook delivery, generate a random WEBHOOK_TOKEN and register the private HTTPS endpoint /api/webhooks/{token} with the sandbox via POST /v1/webhooks. Polling remains active. Redact request bodies and private paths from reverse-proxy logs. Keep chat links confidential. The classifier receives an allowlisted vocabulary with unknown words masked. Names that overlap allowed words may escape recognition. Address collection runs locally.

REMINDER_SECONDS defaults to 900. Handoff follows at twice that delay. The classifier uses only openrouter/free with zero price caps. Free inference is recorded at ₹0. Provider errors route to human review.

## Evaluation

Set ENABLE_EVAL_HOOKS=true only during judging. Send JSON with Content-Type application/json. Use a sandbox key and an open shipment owned by that tenant.

- POST /api/eval/conversations accepts `{"awb":"<awb>","tms_api_key":"<key>"}` and returns `{"conversation_id":"<id>","messages":[{"text":"..."}]}`.
- POST /api/eval/conversations/{id}/messages accepts `{"text":"..."}` and returns `{"messages":[{"text":"..."}]}`. Confirm a proposed action in a separate turn and verify the resulting shipment with GET /v1/shipments/{awb}.

Run `node --import tsx eval/run.ts pilot/sample_conversations.jsonl` with the private pilot pack to regenerate docs/eval-report.md. The harness uses the offline classifier and simulated pincode verification. Keep the pack and credentials out of version control.
[Verification checklist](docs/checklist.md)
