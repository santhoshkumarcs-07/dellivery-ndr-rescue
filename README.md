# Dellivery NDR Rescue

A WhatsApp-style browser chat and operations console connected to the Dellivery TMS sandbox. The agent uses local multilingual rules. The console links to each customer chat. Share the link privately with the intended recipient. Opening a conversation creates a message in the web chat, with no external WhatsApp delivery.

## Run locally

Install Node.js 24. From the project directory run

```sh
node provision.mjs
node --env-file=.env accounts.mjs admin
npm start
```

Provisioning creates a sandbox tenant and writes a private .env file. Skip provisioning if you already have one. Visit http://localhost:3000 and sign in with username `admin` and the generated password. Use Add staff to create individual operator accounts. The initial feed sync may take several minutes due to the 30-request-per-minute limit. Open a shipment and use its chat link in a separate browser window. Confirm the proposed action in chat, then inspect the timeline and the shipment in the sandbox.

## Deployment

Use one Node 24 process with a persistent writable volume and HTTPS. Set the following environment variables in the host's secret manager.

- `TMS_API_KEY` is the operational TMS key. Set `TMS_BASE_URL` to a compatible service URL. The default and evaluation service is the hackathon sandbox.
- `OPS_PASSWORD` is a legacy encryption secret used when DATA_SECRET is absent. Set COOKIE_SECURE=true for HTTPS.
- `DATA_SECRET` is a stable, independent random secret used for stored evaluation credentials.
- `DB_PATH` points to a persistent SQLite file, for example `/data/rescue.sqlite`.
- `PORT` defaults to 3000.
- `POLL_ENABLED=false` disables background feed sync.
- `EVAL_ENABLED=true` enables the public evaluation endpoints. Enable only for the judging window. Local provisioning enables this flag.

Start with `npm start`. Keep the database, secrets and pilot data private. Disable request body logging at the proxy and protect chat links as bearer credentials.

## Automated evaluation

Send JSON with Content-Type application/json. Use a sandbox key and an open AWB belonging to that tenant.

```http
POST /api/eval/conversations

{"awb":"<open AWB>","tms_api_key":"<sandbox key>"}
```

The response has the shape `{"conversation_id":"<id>","messages":[{"text":"<opening>"}]}`.

```http
POST /api/eval/conversations/{id}/messages

{"text":"Tomorrow morning"}
```

The response has the shape `{"messages":[{"text":"<reply>"}]}`. Submit each turn separately, including confirmation. The server waits for the TMS write before returning a success message. STOP suppresses further replies. Check the result with `GET /v1/shipments/{awb}` using the original sandbox bearer key.

Run `node eval.mjs /path/to/sample_conversations.jsonl` against the separately supplied pilot pack. The harness reports action and structured matches by language and outcome. It uses a local pincode stub, models silence and STOP, and uses text patterns for conversational outcomes. Relative dates follow the current IST calendar and Sunday restrictions. Run `npm test` for Node tests.

See [discovery](docs/discovery.md) and [walkthrough](docs/walkthrough.md).


## Container deployment

Build with docker build -t rescue . and mount a persistent writable volume at /data. Provide the secrets listed above via the host environment. Run node accounts.mjs admin once with the same volume before starting the service. The image expects HTTPS at the reverse proxy. For a localhost-only container set COOKIE_SECURE=false.

See the [live demonstration](docs/demo.md) and [walkthrough](docs/walkthrough.md).
