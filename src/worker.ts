import "./dashboard-client.js";
import { isDisabled } from "./reminder-controls.js";
import makeWASocket, { generateMessageIDV2, useMultiFileAuthState, WAMessageStatus } from "baileys";
import pino from "pino";
import { setTimeout as sleep } from "node:timers/promises";
import { record } from "./activity.js";
import { upcoming } from "./plans.js";
import { due, claim, status, attempted, deliveryText } from "./delivery.js";

const live = process.argv.includes("--live");
const scan = () => upcoming(new Date(), 1, true);

async function sendBatch(target: number) {
  const { state, saveCreds } = await useMultiFileAuthState("data/whatsapp-auth");
  const owner = state.creds.me?.id;
  if (!owner) throw Error("Pairing required");
  const socket = makeWASocket({auth:state, logger:pino({level:"silent"}), markOnlineOnConnect:false});
  let saves = Promise.resolve();
  let disconnected = false;
  const pending = new Set<string>();
  socket.ev.on("creds.update", () => {
    saves = saves.then(saveCreds);
    void saves.catch(() => socket.end(new Error("Session save failed")));
  });
  function receipt(id: string | null | undefined, result: string) {
    if (id && pending.delete(id)) status(id,result);
  }
  socket.ev.on("message-receipt.update", updates => {
    for (const {key,receipt:info} of updates) {
      if (info.receiptTimestamp || info.readTimestamp) receipt(key.id,"DELIVERED");
    }
  });
  socket.ev.on("messages.update", updates => {
    for (const {key,update} of updates) {
      if (update.status === WAMessageStatus.ERROR) receipt(key.id,"ERROR");
      if ((update.status ?? 0) >= WAMessageStatus.DELIVERY_ACK) receipt(key.id,"DELIVERED");
    }
  });
  try {
    await new Promise<void>((resolve,reject) => {
      const timer = setTimeout(() => reject(Error("Connection timeout")),15000);
      socket.ev.on("connection.update", ({connection}) => {
        if (connection === "open") {
          clearTimeout(timer);
          resolve();
        } else if (connection === "close") {
          clearTimeout(timer);
          disconnected = true;
          reject(Error("Disconnected"));
        }
      });
    });
    const groups = await socket.groupFetchAllParticipating();
    if (target > Date.now()) await sleep(target - Date.now());
    const plans = await scan();
    for (const plan of plans) {
      if (disconnected) break;
      if (!plan.group || !due(plan,Date.now())) continue;
      const {jid,name} = plan.group;
      if (groups[jid]?.subject !== name) {
        record("ERROR","Group changed or unavailable. Review mapping.");
        continue;
      }
      const id = generateMessageIDV2(owner);
      const now = Date.now();
      const message = deliveryText(plan, now);
      if (!claim({...plan, message},owner,id,now)) continue;
      pending.add(id);
      try {
        await socket.sendMessage(jid,{text:message},{messageId:id});
        status(id,"SUBMITTED");
      } catch {
        receipt(id,"UNCONFIRMED");
      }
    }
    const deadline = Date.now()+15000;
    while (!disconnected && pending.size && Date.now()<deadline) await sleep(250);
  } finally {
    for (const id of pending) status(id,"UNCONFIRMED");
    socket.end(undefined);
    await saves;
  }
}

async function run() {
  if (!live) {
    const plans = await scan();
    console.log(`Dry run: ${plans.length} plans, ${plans.filter(p=>p.group).length} mapped, ${plans.filter(p=>due(p,Date.now())).length} due.`);
    return;
  }
  record("AUTOMATION","Live worker started");
  let failed = false;
  for (;;) {
    try {
      const plans = await scan();
      const imminent = plans.find(plan => plan.group && !isDisabled(plan) && !attempted(plan) && +plan.at <= Date.now()+12000);
      if (imminent) await sendBatch(+imminent.at);
      if (failed) record("AUTOMATION","Connection restored");
      failed = false;
      const next = plans.find(plan => plan.group && !isDisabled(plan) && !attempted(plan));
      await sleep(next ? Math.max(imminent ? 5000 : 1000,Math.min(30000,+next.at-Date.now()-12000)) : 30000);
    } catch {
      if (!failed) record("ERROR","Calendar or WhatsApp unavailable. Retrying.");
      failed = true;
      await sleep(5000);
    }
  }
}
await run();
