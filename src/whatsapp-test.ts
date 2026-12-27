import "./dashboard-client.js";
import { record } from "./activity.js";
import makeWASocket, { generateMessageIDV2, useMultiFileAuthState, WAMessageStatus } from "baileys";
import pino from "pino";

process.umask(0o077);
const number = process.argv[2]?.replace(/[+\s-]/g, "") ?? "";
if (!/^[1-9]\d{7,14}$/.test(number)) {
  console.error("Supply an international WhatsApp number.");
  process.exit(1);
}

const { state, saveCreds } = await useMultiFileAuthState("data/whatsapp-auth");
if (!state.creds.me?.id) {
  console.error("Pair WhatsApp first.");
  process.exit(1);
}

const socket = makeWASocket({
  auth: state,
  markOnlineOnConnect: false,
  logger: pino({ level: "silent" }),
});
let pending = Promise.resolve();
let attempted = false;
let finished = false;
const messageId = generateMessageIDV2(state.creds.me.id);
let submitted = false;
let delivered = false;

function checkDelivery() {
  if (submitted && delivered) finish(0, "WhatsApp reported delivery of the direct test message.");
}

socket.ev.on("messages.update", updates => {
  for (const { key, update } of updates) {
    if (key.id !== messageId || update.status == null) continue;
    if (update.status === WAMessageStatus.ERROR) {
      finish(1, "WhatsApp reported a send error.");
      return;
    }
    if (update.status >= WAMessageStatus.DELIVERY_ACK) delivered = true;
  }
  checkDelivery();
});
const timeout = setTimeout(() => finish(1, "WhatsApp did not confirm the test. Check the chat before retrying."), 30_000);

function finish(status: number, message: string) {
  if (finished) return;
  finished = true;
  record(status === 0 ? "DELIVERED" : "UNCONFIRMED", message, messageId);
  clearTimeout(timeout);
  socket.end(undefined);
  const stream = status ? process.stderr : process.stdout;
  stream.write(message + "\n", () => process.exit(status));
}

socket.ev.on("creds.update", () => {
  pending = pending.then(saveCreds);
  void pending.catch(() => finish(1, "The local session could not be saved. Check the chat before retrying."));
});

socket.ev.on("connection.update", async ({ connection }) => {
  if (connection === "close") {
    finish(1, "WhatsApp disconnected. Check the chat before retrying.");
    return;
  }
  if (connection !== "open" || attempted || finished) return;
  attempted = true;
  try {
    const matches = await socket.onWhatsApp(number);
    const recipient = matches?.find(entry => entry.exists);
    if (!recipient || finished) {
      finish(1, "The number could not be verified on WhatsApp.");
      return;
    }
    record("SENDING", "Direct test", messageId);
    const result = await socket.sendMessage(recipient.jid, {
      text: "This is a test of the WhatsApp reminder service.",
    }, { messageId });
    if (!result?.key.id) throw new Error("Missing message ID");
    await pending;
    record("SUBMITTED", "Awaiting receipt", messageId);
    submitted = true;
    checkDelivery();
  } catch {
    finish(1, "WhatsApp did not confirm the test. Check the chat before retrying.");
  }
});
