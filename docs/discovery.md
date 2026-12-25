# Dellivery NDR rescue pilot

## Who needs this

Ritu manages last-mile outcomes across 2,000 D2C brands. Fatima's 40-person Gurugram desk works through a spreadsheet and calls customers after a failed attempt. They reach about 35%, often after the courier has already marked a return. The courier needs one accurate instruction on the next run. Customers need a quick way to correct a mistake or decline in their own language.

About 18% of COD orders fail on the first attempt. Each return to origin (RTO) costs the brand ₹150–200 in two-way freight. The pilot targets the interval between failure and dispatch of the next run.

## Five-day scope

Poll the open NDR feed and verify webhook signals against TMS, open a private web chat per report and let the desk share its link. Support English, Hindi, Hinglish and Tamil. Confirm a valid IST slot within today through three days ahead, excluding Sundays. Collect house number, street, city, landmark and serviceable pincode for corrections. Request prepaid conversion through the TMS, which handles the payment link. Ask once about household orders after a denial. Require explicit return confirmation before recording RTO. Redirect abuse once, then close politely if it continues. For silent chats, check every minute for a reminder at 15 minutes and desk review at 30 minutes after creation.

The desk can inspect the timeline and take over. The pilot excludes automated WhatsApp delivery, voice calling, payment collection, refund decisions and courier routing. Use the following pilot definitions for reporting. Measuring actual reach requires delivery receipts or customer replies.

## Four-week decision

Use the same pilot brands and shipment eligibility as the baseline. Deduplicate by AWB and let each cohort mature through final disposition. Compare with a concurrent group using the existing desk process where possible.

- RTO rate = returned shipments / eligible failed shipments. Validate the baseline denominator with Ritu before comparing 31% with the target below 24%.
- Re-attempt success = deliveries on the next attempt / completed next attempts. Target above 70%. Report pending attempts separately.
- Median resolution time = elapsed time from failure to confirmed disposition. Target under two hours. Track unresolved age alongside the median.
- Contact within 30 minutes = customers reached within 30 minutes / eligible failures. Replied = distinct NDRs with a customer message. Reply rate = replied / contacted. Compare separately with the 35% phone reach baseline.
- Contacted = distinct NDRs with an opening message. Resolved = distinct NDRs with a confirmed terminal outcome. Resolution rate = resolved / contacted. Track chat creation to resolution separately from failure to resolution.
- Rescued = distinct NDRs with a verified slot, address or prepaid correction. Rescue rate = rescued / contacted. Count each case once. Exclude returns, opt-outs and unverified writes.
- Model cost per rescue = total cohort model spend in INR / verified rescues. Convert billed usage at configured rates and exchange rate. Report unavailable for missing inputs or zero rescues. Review above ₹10 with finance.

## Risks and controls

A TMS timeout can hide a successful booking. Persist the intended write and its idempotency key before sending. Retry with the same key and reconcile uncertain results against the shipment timeline. Audit duplicate bookings and incorrect slots daily.

A 2,000-event backlog takes 40 feed calls at 50 per page. At 30 calls per minute, reads compete with customer writes. Track oldest unprocessed event and prioritize pending customer decisions during rollout.

Keep phone numbers and addresses out of logs and external AI services. Limit access to the case database and private links. On STOP, suppress further outreach and record the opt-out in TMS. Never promise discounts, refunds or free delivery. Review ambiguous requests with the desk.


## Evidence and assumptions

The pilot client brief supplies staffing, reach, costs, failure rates and four-week goals. The kick-off transcript supplies language needs, desk rules, finance threshold and integration constraints. See [sandbox shapes](tms-shapes.md) for observed API fields. The cohort definitions, reporting formulas, reminder timing and clarification rules are [pilot assumptions](assumptions.md). The brief gives no baseline for re-attempt success, resolution time, rescue rate or model cost. Establish these during rollout.
