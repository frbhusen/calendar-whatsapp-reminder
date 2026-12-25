import { db, record } from "./activity.js";
import makeWASocket, { generateMessageIDV2, useMultiFileAuthState, WAMessageStatus } from "baileys";
import pino from "pino";

db.exec(`CREATE TABLE IF NOT EXISTS outgoing (
  id TEXT PRIMARY KEY, owner TEXT, jid TEXT, body TEXT, created INTEGER, original TEXT, status TEXT
)`);

export function history() {
  return db.prepare(`SELECT rowid, * FROM outgoing ORDER BY rowid DESC LIMIT 50`).all();
}

export async function direct(number: string, text: string, previous?: ReturnType<typeof history>[number]) {
  const { state, saveCreds } = await useMultiFileAuthState("data/whatsapp-auth");
  const owner = state.creds.me?.id;
  if (!owner || (previous && previous.owner !== owner)) throw new Error("Check linked account");
  const id = generateMessageIDV2(owner);
  const socket = makeWASocket({ auth: state, markOnlineOnConnect: false, logger: pino({level:"silent"}) });
  let saves = Promise.resolve();
  let started = false;
  let closed = false;
  socket.ev.on("creds.update", () => {
    saves = saves.then(saveCreds);
    void saves.catch(() => socket.end(new Error("Session save failed")));
  });
  const result = await new Promise<string>(resolve => {
    const timeout = setTimeout(() => finish("UNCONFIRMED"), 35000);
    function finish(status: string) {
      if (closed) return;
      closed = true;
      clearTimeout(timeout);
      resolve(status);
    }
    socket.ev.on("messages.update", updates => {
      for (const {key, update} of updates) {
        if (key.id !== id || update.status == null) continue;
        if (update.status === WAMessageStatus.ERROR) finish("ERROR");
        if (update.status >= WAMessageStatus.DELIVERY_ACK) finish("DELIVERED");
      }
    });
    socket.ev.on("connection.update", async ({connection}) => {
      if (connection === "close") finish("UNCONFIRMED");
      if (connection !== "open" || started || closed) return;
      started = true;
      try {
        const jid = previous ? String(previous.jid) : (await socket.onWhatsApp(number))?.find(x => x.exists)?.jid;
        if (!jid || !jid.endsWith("@s.whatsapp.net")) return finish("ERROR");
        if (closed) return;
        const original = previous ? String(previous.original ?? previous.id) : null;
        db.prepare("INSERT INTO outgoing VALUES (?, ?, ?, ?, ?, ?, ?)").run(id,owner,jid,text,Date.now(),original,"PENDING");
        record(original ? "EDITING" : "SENDING", "Direct message", id);
        const edit = original ? {remoteJid:jid, fromMe:true, id:original} : undefined;
        await socket.sendMessage(jid, {text, ...(edit && {edit})}, {messageId:id});
        if (!closed) record("SUBMITTED", "Awaiting receipt", id);
      } catch {
        finish("UNCONFIRMED");
      }
    });
  });
  socket.end(undefined);
  await saves.catch(() => record("ERROR", "Session save failed"));
  db.prepare("UPDATE outgoing SET status=? WHERE id=?").run(result,id);
  record(result, "Direct message", id);
  return result;
}
