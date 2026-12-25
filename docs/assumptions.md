# Pilot decisions and open questions

Sources are the pilot client brief, kick-off transcript and TMS contract. The following are working assumptions for review.

| Question | Decision |
|---|---|
| End abuse immediately or try again? | Give one neutral redirect, then close politely. Abuse alone never means RTO. |
| What if the customer denies ordering? | Ask once whether a household member ordered. Require explicit return confirmation before writing RTO. |
| Does STOP allow a final reply? | The brief prohibits further contact. Show a local opt-out receipt in the current chat, suppress all outbound messages and reminders, and persist the opt-out across NDRs. |
| What happens after silence? | One configurable reminder at 15 minutes, handoff at 30 minutes. These delays are assumptions. |
| How can the desk reach everyone within 30 minutes? | Measure failed attempt to chat creation separately from actual customer engagement. A private link needs a distribution channel. |
| Are webhooks reliable? | Treat them as signals and re-read the TMS. Poll as a fallback, prioritising interactive calls. |
| Which address fields matter? | Require house number, street, landmark, city and a serviceable six-digit pincode. Ask for missing fields. |
| Who sends prepaid links? | TMS handles payment links. The agent only confirms the payment mode. |
| What does rescue mean? | Count verified corrective writes, separately from delivered parcels. Track actual reattempt success and RTO when outcome data is available. |
| What counts as cost? | Show model spend per verified rescue using configured rates and exchange rate. Report missing inputs as unavailable. Finance review threshold is ₹10. |
| How to handle unknown reasons and language ambiguity? | Use an open question, preserve script, clarify once and hand off after two failed attempts. |
| What is the baseline? | Use the brief's 31% RTO and 35% manual reach. Four-week targets are under 24% RTO, above 70% reattempt success and median resolution under two hours. |
