# Teaching Session Reminders — maintainer handoff

The teacher uses a personal WhatsApp account and the primary Google Calendar.
Production runs as a systemd user service on headless Debian 13 x86-64.
The laptop is a development machine and SSH dashboard client. Check the actual service state on both hosts before a
cutover. The committed unit assumes the server layout documented in README.md.
Never assume the laptop database is current after a move.

## Where changes take effect

The server owns the live SQLite database, linked WhatsApp keys and Calendar
tokens. The ignored `dashboard.local` file on the laptop holds one SSH
destination. With that file present, `npm run monitor` opens the server UI in
the laptop terminal. The two views share one database. No offline merge exists.
Check for SERVER ACTIVITY on the laptop. Never assume a local [OFF] flag on
a disconnected installation has reached production.

Keep the dashboard-client import first in redirected entry points so local
database and session initialization cannot run before SSH forwarding. The
launcher also routes previews, mapping management, group review and dry-run
worker scans. It blocks local pairing, standalone test sends and live workers
on a configured laptop. Calendar authorization is a separate local flow.
Keep the remote paths in src/dashboard-client.ts aligned with the systemd unit.
Publishing code to GitHub does not deploy it or copy edits to templates.json.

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
- src/reminder-controls.ts stores opt-outs by event instance, reminder kind
  and Damascus reminder date. Keep disabled plans visible and enforce opt-outs
  in both the due check and atomic delivery claim. Do not copy laptop state
  over the production database to synchronize dashboard settings.
  A moved reminder on a different Damascus date needs a new opt-out.
  Re-enabling a late reminder before class can make it immediately due.
  Keep explicit desired-state writes and the transaction that rejects
  changes once a delivery attempt exists.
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
  src/manage-mappings.ts is the approval and per-group settings CLI.
- src/schedule.ts computes reminder times. src/plans.ts joins calendar data,
  confirmed mappings and per-occurrence drafts. src/templates.ts formats text.
- src/worker.ts scans, reconnects and rechecks eligibility. src/delivery.ts
  atomically claims (eventId, kind) and tracks delivery. src/activity.ts
  initializes the private SQLite database in data/ with WAL enabled.
- src/dashboard-client.ts redirects laptop dashboard and management commands
  over SSH when the ignored dashboard.local file exists. Deploy code only.
  Never deploy that file, fall back to local writes on connection failure,
  or launch a second live worker. Messages views observe SQLite data_version.
- src/monitor.ts is the terminal entry point. It opens src/messages.ts for
  the daily viewer and src/composer.ts for edits and direct messages.
  src/direct.ts stores direct attempts. src/whatsapp-test.ts sends a real
  message when given a phone number. Never use it as an automated test.
- site/ holds copies of the public app information and privacy pages.
  Their public deployment is managed separately in the portfolio repository.

## Verification and release

Run npm ci, npm run check:runtime, then node check-delivery.mjs. The latter
uses a temporary database and a second process to exercise restart behavior.
Use `npm run preview` and `node dist/worker.js --worker` for read-only
Calendar checks. On a paired laptop these use the deployed server code.
Test local changes against fixtures in an isolated directory without
dashboard.local or production state. The --live flag enables real delivery. A dry
run does not stop a running systemd service. Use npm run monitor to inspect
status. Inspect git diff --cached and git check-ignore before publishing.

For dashboard changes, verify that two viewers reflect disable, re-enable and
draft changes on the same fixture database. Check that the other reminder and
the next occurrence stay eligible. Simulate failed SSH and verify that no
laptop write occurs. The Messages view polls SQLite data_version every second
and reuses cached Calendar events until a manual refresh or reopen.

The repository does not contain production state. Transfer it only over SSH,
with the old worker stopped and SQLite backed up consistently. Preserve the
entire WhatsApp session. Confirm server time, permissions, enabled service,
linger, mapping counts, Calendar access and receipt history before declaring
deployment complete. See README.md for operator commands. Keep incident
updates free of credentials and student information.
