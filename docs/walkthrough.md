# Walkthrough notes

## Live demonstration

1. Open the ops console and choose an active unreachable-customer case. Note the AWB, failure time and preferred language. Open its customer link in another window.
2. Ask for a valid slot in the customer's language. Check the proposed date against IST and confirm it. Show the timeline and compare the recorded slot with the sandbox shipment's next attempt. Explain that the rescue count records an accepted intervention. Verify delivery separately using final shipment records. The console measures time from chat creation, so add feed delay when reporting against the two-hour target.
3. Use a separate address case to demonstrate pincode validation. Show desk takeover on another active case and send a human reply. Use a disposable case for STOP and verify the opt-out in TMS.
4. Show the sample evaluation results and inspect a real mismatch. Explain how the team would improve that case and rerun the same dataset.

## Role-play with Ritu

**Ritu:** The customer asked for tomorrow evening. The courier sees tomorrow morning. What happened?

**FDE:** I'll check the customer's exact words, the agent's confirmation, the accepted TMS slot and the courier's view for this AWB. I'll ask Fatima to contact dispatch immediately to prevent a wrong run and check whether the customer has opted out before any outreach.

**Ritu:** Can you just book evening again?

**FDE:** First we need dispatch to confirm the existing booking can be corrected. A second booking could put the shipment on two runs. If the first response was lost, we reconcile the original write using its idempotency key. A changed slot requires a separately authorized correction. I'll confirm the final slot with dispatch and update the customer through the desk if permitted.

**Ritu:** How do we prevent a repeat?

**FDE:** If the confirmation showed morning, I'll investigate language parsing and whether the customer corrected the proposal. If it showed evening, I'll compare the submitted payload with the TMS record and courier sync. I'll pause the affected flow, review similar cases, add a regression test and verify the fix on a sandbox shipment before restarting.

## Scope and week one

I chose a local multilingual decision flow and private web chat to test the full booking path without sending addresses to an external model. The desk still distributes links. In production I'd connect approved WhatsApp templates and delivery receipts, enforce operator identities and add retention rules.

Start with a small brand cohort and a comparable desk group. Daily, review failure-to-contact latency, response and opt-out rates, pending writes, duplicate bookings, wrong-slot reports, handoff queue age and median resolution time. Break results down by language, brand and reason. Review missed cases with Fatima. Track final deliveries and returns once the cohort matures. Report cost per incremental delivery only when the comparison supports it.

