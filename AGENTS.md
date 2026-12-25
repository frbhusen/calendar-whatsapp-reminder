# Teaching Session Reminders — maintainer handoff

The teacher uses a personal WhatsApp account and the primary Google Calendar.
The intended production host is a headless Debian 13 x86-64 server. The laptop
is for development. Check the actual service state on both hosts before a
cutover. The committed unit assumes the server layout documented in README.md.
Never assume the laptop database is current after a move.

## Decisions and invariants

- Only approved Calendar title → WhatsApp group ID mappings may send. Existing
  approvals live in SQLite, including the make-up class (تعويض) mapped to the
  regular group. Keep IDs, numbers, titles, OAuth secrets and session files
  out of source, logs shared externally and commits.
- Calendar is read-only. Expand recurring events, omit cancelled and all-day
  entries, accept Scratch, Python, PictoBlox and Picto prefixes. Normalization
  suggests candidates only. Compare the exact title, saved group ID, linked
  owner and live group name on dispatch. Re-review changed mappings.
- Schedule in Asia/Damascus. Render class time in Europe/Berlin for Germany
  and the Netherlands, including summer time. Keep the approved Arabic wording
  and blue heart in templates.json. The morning default is 10:00 Damascus.
- A missed reminder stays due until the class starts. Send both overdue types
  when appropriate. Keep the shorter countdown accurate. Never send after
  class starts. An early class may only need the ten-minute reminder.
- An ID returned by sendMessage does not prove delivery. Respect receipts.
  Group delivery means at least one recipient. An ambiguous send stays claimed
  across restarts. Review actual chat history before any manual retry.
- Live scheduled reminders to confirmed groups were authorized. Additional
  direct or group tests need explicit permission. Use dry runs by default.
  Never run two live workers against independent copies of the database.
  Do not pair again or run simultaneous WhatsApp clients with the same keys.

## Code map

- src/calendar-authorize.ts handles desktop sign-in, PKCE and atomic token
  replacement. src/calendar.ts queries the primary calendar and paginates.
- src/matching.ts and src/mappings.ts generate and persist proposals.
  src/manage-mappings.ts is the local approval and per-group settings CLI.
- src/schedule.ts computes reminder times. src/plans.ts joins calendar data,
  confirmed mappings and per-occurrence drafts. src/templates.ts formats text.
- src/worker.ts scans, reconnects and rechecks eligibility. src/delivery.ts
  atomically claims (eventId, kind) and tracks delivery. src/activity.ts
  initializes the private SQLite database in data/ with WAL enabled.
- src/monitor.ts is the terminal entry point. It opens src/messages.ts for
  the daily viewer and src/composer.ts for edits and direct messages.
  src/direct.ts stores direct attempts. src/whatsapp-test.ts sends a real
  message when given a phone number. Never use it as an automated test.
- site/ holds copies of the public app information and privacy pages.
  Their public deployment is managed separately in the portfolio repository.

## Verification and release

Run npm ci, npm run check:runtime, then node check-delivery.mjs. The latter
uses a temporary database and a second process to exercise restart behavior.
With authorized local secrets, npm run preview and node dist/worker.js --worker
read Calendar without sending. The --live flag enables real delivery. A dry
run does not stop a running systemd service. Use npm run monitor to inspect
status. Inspect git diff --cached and git check-ignore before publishing.

The repository does not contain production state. Transfer it only over SSH,
with the old worker stopped and SQLite backed up consistently. Preserve the
entire WhatsApp session. Confirm server time, permissions, enabled service,
linger, mapping counts, Calendar access and receipt history before declaring
deployment complete. See README.md for operator commands. Keep incident
updates free of credentials and student information.
