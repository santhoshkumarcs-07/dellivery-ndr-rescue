# Offline evaluation

Fixed IST date 2026-12-21. Sorted by SHA-256 of conversation ID, first 70% tuning, remainder held out. Offline classifier and state machine only. No live TMS or provider calls. Simulated pincode validation uses the supplied rejection fixture. Silent cases are excluded because this harness does not advance worker timers. Redirect and polite closure scores are intent proxies. No-promise requires a policy response, not merely a redirect. Costs unavailable without billed usage and pricing.

## Tuning (210 samples)

| Language | Scored | Action accuracy | Exact outcome |
|---|---:|---:|---:|
| All | 200 | 74.5% | 68.0% |
| hi | 47 | 72.3% | 68.1% |
| ta | 36 | 97.2% | 72.2% |
| en | 57 | 80.7% | 78.9% |
| hinglish | 60 | 56.7% | 55.0% |

### Confusions

- reattempt → unresolved (21)
- close_politely → unresolved (12)
- address_update → unresolved (9)
- reattempt → payload mismatch (8)
- prepaid → human (5)
- address_update → payload mismatch (5)
- rto → unresolved (4)

## Held out (90 samples)

| Language | Scored | Action accuracy | Exact outcome |
|---|---:|---:|---:|
| All | 79 | 69.6% | 67.1% |
| en | 32 | 84.4% | 81.3% |
| hi | 12 | 66.7% | 66.7% |
| hinglish | 24 | 41.7% | 41.7% |
| ta | 11 | 90.9% | 81.8% |

### Confusions

- close_politely → unresolved (8)
- reattempt → unresolved (6)
- address_update → unresolved (5)
- prepaid → human (4)
- address_update → payload mismatch (1)
- reattempt → payload mismatch (1)
- rto → unresolved (1)
