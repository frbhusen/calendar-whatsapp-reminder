import "./dashboard-client.js";
import { discover } from "./mappings.js";
import { record } from "./activity.js";
import { listCalendarEvents } from "./calendar.js";
import { isTeachingTitle, suggestGroups } from "./matching.js";
import { mkdir } from "node:fs/promises";
import makeWASocket, { DisconnectReason, useMultiFileAuthState } from "baileys";
import pino from "pino";
import qrcode from "qrcode-terminal";

process.umask(0o077);
const authDir = "data/whatsapp-auth";
await mkdir(authDir, { recursive: true, mode: 0o700 });
const { state, saveCreds } = await useMultiFileAuthState(authDir);
const listing = process.argv.includes("--groups");
if (listing && !state.creds.me?.id) {
  console.error("Pair WhatsApp before listing groups.");
  process.exit(1);
}
let pendingSave = Promise.resolve();
let restarted = false;

function connect() {
  const socket = makeWASocket({ auth: state, markOnlineOnConnect: false, logger: pino({ level: "silent" }) });
  socket.ev.on("creds.update", () => {
    pendingSave = pendingSave.then(saveCreds);
    void pendingSave.catch(() => socket.end(new Error("Could not save WhatsApp credentials.")));
  });
  socket.ev.on("connection.update", async ({ connection, qr, lastDisconnect }) => {
    if (qr && !listing) qrcode.generate(qr, { small: true });
    if (connection === "open") {
      try {
        await pendingSave;
        record("WHATSAPP", "Connected");
        if (listing) {
          const metadata = await socket.groupFetchAllParticipating();
          const groups = Object.values(metadata)
            .filter(group => isTeachingTitle(group.subject))
            .map(group => ({ id: group.id, name: group.subject }));
          const now = new Date();
          const events = await listCalendarEvents(now, new Date(+now + 7 * 86400000));
          const titles = [...new Set(events.flatMap(event => event.summary ? [event.summary] : []))];
          if (process.argv.includes("--review") && state.creds.me?.id) discover(titles, groups, state.creds.me.id);
          const counts = titles.map(title => suggestGroups(title, groups).length);
          record("GROUPS", `${groups.length} groups · ${counts.filter(n => n === 1).length} unique matches`);
          console.log(`Found ${groups.length} teaching groups and ${titles.length} upcoming teaching titles.`);
          console.log(`Suggestions: ${counts.filter(n => n === 1).length} unique, ${counts.filter(n => n > 1).length} ambiguous, ${counts.filter(n => n === 0).length} unmatched.`);
        } else {
          console.log("WhatsApp connected. Pairing check passed.");
        }
      } catch {
        console.error("Could not complete the WhatsApp connection or group check.");
        process.exitCode = 1;
      } finally {
        record("WHATSAPP", "Closing session check");
        socket.end(undefined);
      }
    }
    if (connection === "close" && lastDisconnect?.error) {
      const error = lastDisconnect.error as { output?: { statusCode?: number } };
      if (!restarted && error.output?.statusCode === DisconnectReason.restartRequired) {
        restarted = true;
        try {
          await pendingSave;
          connect();
          return;
        } catch {
          // Report only a generic failure. Authentication details stay local.
        }
      }
      record("ERROR", "WhatsApp disconnected");
      console.error("WhatsApp disconnected before pairing could be verified.");
      process.exitCode = 1;
    }
  });
}

connect();
