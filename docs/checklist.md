# Pilot verification checklist

| Requirement | Implementation | Evidence and limits |
|---|---|---|
| M1 | [Discovery](discovery.md), [assumptions](assumptions.md) | Reviewed against the brief and transcript. Baseline denominator needs client confirmation. |
| M2 | [Client](../server/tms/index.ts), [sync](../server/sync/index.ts) | [Lost response test](../server/sync/dispatch.test.ts) verifies the slot case. Webhook delivery and full fault matrix remain unverified. |
| M3 | [Agent](../server/agent/index.ts), [provider](../server/provider/index.ts) | [Decision tests](../server/agent/decisions.test.ts) cover four languages. [Offline evaluation](eval-report.md) shows remaining errors. Live model quality is unverified. |
| M4 | [Outbox and timeline](../server/service.ts), [schema](../db/schema.sql) | [Database test](../db/schema.test.ts), [hostile test](../tests/e2e/hostile.test.ts) and [sandbox smoke](../smoke.ts) cover writer exclusion, overlapping STOP and confirmation, and one real reschedule. Full restart and all-action fault testing remain open. |
| M5 | [Console](../web/src/main.tsx), [chat](../web/src/chat.tsx) | [API tests](../server/api/index.test.ts) and local browser checks. Mobile layout and full takeover workflow need device testing. |
| M6 | [Safety](../server/safety/index.ts) | [Masking tests](../server/safety/index.test.ts) and [hostile test](../tests/e2e/hostile.test.ts). Names overlapping allowed vocabulary remain a masking limitation. |
| G1 | [Harness](../eval/run.ts) | [Report](eval-report.md) uses a fixed split and offline classifier. Silent cases are excluded. Cost needs billed usage and provider rates. |
| G2 | [Brand settings](../web/src/brands.tsx) | [API](../server/api/index.ts) and [agent](../server/agent/index.ts) enforce policy on new chats. UI save needs browser verification. |
| Bonus | Native-script templates and pincode validation | [Agent tests](../server/agent/decisions.test.ts) and [sandbox shapes](tms-shapes.md). Voice calling is unimplemented. |

Local verification used Node 24, embedded PostgreSQL and the sandbox. Type checking and the Vite build passed. Vitest reported 24 passing tests in nine files. The smoke test used a deterministic classifier and returned REATTEMPT_SCHEDULED with one booking after two confirmations. Hosting, Docker execution and public hook checks remain pending.
