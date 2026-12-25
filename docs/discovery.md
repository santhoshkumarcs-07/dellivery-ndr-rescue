# Dellivery NDR rescue pilot

## Who needs this

Ritu manages last-mile outcomes across 2,000 D2C brands. Fatima's 40-person Gurugram desk works through a spreadsheet and calls customers after a failed attempt. They reach about 35%, often after the courier has already marked a return. The courier needs one accurate instruction on the next run. Customers need a quick way to correct a mistake or decline in their own language.

About 18% of COD orders fail on the first attempt. Each return to origin (RTO) costs the brand ₹150–200 in two-way freight. The pilot targets the interval between failure and dispatch of the next run.

## Five-day scope

Poll the open NDR feed, open a private web chat per report and let the desk share its link. Support English, Hindi, Hinglish and Tamil. Confirm a valid IST slot within today through three days ahead, excluding Sundays. Collect a house address, landmark and serviceable pincode for corrections. Request prepaid conversion through the TMS, which handles the payment link. Accept an explicit refusal or persistent denial of the order and record RTO. Stop on abuse. For silent chats, check every minute for a reminder at 15 minutes and desk review at 30 minutes after creation.

The desk can inspect the timeline and take over. The pilot excludes automated WhatsApp delivery, voice calling, payment collection, refund decisions and courier routing. The console counts any case with a message as contacted. Its median runs from chat creation to confirmed TMS action. Measuring actual reach requires delivery receipts or customer replies.

## Four-week decision

Use the same pilot brands and shipment eligibility as the baseline. Deduplicate by AWB and let each cohort mature through final disposition. Compare with a concurrent group using the existing desk process where possible.

- RTO rate = returned shipments / eligible failed shipments. Validate the baseline denominator with Ritu before comparing 31% with the target below 24%.
- Re-attempt success = deliveries on the next attempt / completed next attempts. Target above 70%. Report pending attempts separately.
- Median resolution time = elapsed time from failure to confirmed disposition. Target under two hours. Track unresolved age alongside the median.
- Contact within 30 minutes = customers reached within 30 minutes / eligible failures. Track reply rate separately against the desk's 35% reach figure.
- Cost per rescue = incremental channel, hosting and desk costs / incremental deliveries over the comparison group. Investigate costs above ₹10.

## Risks and controls

A TMS timeout can hide a successful booking. Persist the intended write and its idempotency key before sending. Retry with the same key and reconcile uncertain results against the shipment timeline. Audit duplicate bookings and incorrect slots daily.

A 2,000-event backlog takes 40 feed calls at 50 per page. At 30 calls per minute, reads compete with customer writes. Track oldest unprocessed event and prioritize pending customer decisions during rollout.

Keep phone numbers and addresses out of logs and external AI services. Limit access to the case database and private links. On STOP, suppress further outreach and record the opt-out in TMS. Never promise discounts, refunds or free delivery. Review ambiguous requests with the desk.

