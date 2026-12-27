import { isDisabled, reminderDay } from "./reminder-controls.js";
import { db, record } from "./activity.js";
import { mapping } from "./mappings.js";
import type { upcoming } from "./plans.js";

export type Plan = Awaited<ReturnType<typeof upcoming>>[number];

db.exec(`CREATE TABLE IF NOT EXISTS deliveries (
 eventId TEXT NOT NULL, kind TEXT NOT NULL, jid TEXT NOT NULL, name TEXT NOT NULL,
 id TEXT UNIQUE NOT NULL, body TEXT NOT NULL, created INTEGER NOT NULL,
 status TEXT NOT NULL, PRIMARY KEY(eventId,kind)
)`);

export function attempted(plan: Plan) {
  return !!db.prepare("SELECT 1 FROM deliveries WHERE eventId=? AND kind=?").get(plan.eventId,plan.kind);
}

export function due(plan: Plan, now: number) {
  const delay = now - +plan.at;
  return !isDisabled(plan) && !!plan.group && delay >= 0 && +plan.start > now && !attempted(plan);
}

export function deliveryText(plan: Plan, now: number) {
  if (plan.custom || plan.kind !== "pre-session") return plan.message;
  const minutes = Math.ceil((+plan.start - now) / 60000);
  if (minutes >= 10) return plan.message;
  const arabic = minutes === 1 ? "دقيقة" : minutes === 2 ? "دقيقتين"
    : minutes.toLocaleString("ar-EG") + " دقائق";
  return plan.message.replace("عشر دقائق", arabic)
    .replace("ten minutes", minutes === 1 ? "one minute" : minutes + " minutes");
}

export function claim(plan: Plan, owner: string, id: string, now: number) {
  const group = mapping(plan.title);
  if (!group || !due(plan,now) || group.owner !== owner || group.jid !== plan.group?.jid ||
      !group.jid.endsWith("@g.us") || !plan.message.trim()) return false;
  const result = db.prepare(`INSERT OR IGNORE INTO deliveries
    (eventId,kind,jid,name,id,body,created,status) SELECT ?,?,?,?,?,?,?,'PENDING' WHERE NOT EXISTS (SELECT 1 FROM disabled_reminders WHERE eventId=? AND kind=? AND day=?)`)
    .run(plan.eventId,plan.kind,group.jid,group.name,id,plan.message,now,plan.eventId,plan.kind,reminderDay(plan));
  if (result.changes) record("SENDING",plan.kind,id);
  return !!result.changes;
}

export function status(id: string, value: string) {
  const result = db.prepare(`UPDATE deliveries SET status=? WHERE id=? AND status IN ('PENDING','SUBMITTED')
    AND status<>?`).run(value,id,value);
  if (result.changes) record(value,"Group reminder",id);
}
