import { db, record } from "./activity.js";

export interface ReminderOccurrence {
  eventId: string;
  kind: string;
  at: Date;
  start: Date;
}

const dayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Damascus" });
export const reminderDay = (plan: ReminderOccurrence) => dayFormat.format(plan.at);

db.exec(`CREATE TABLE IF NOT EXISTS disabled_reminders (
  eventId TEXT NOT NULL, kind TEXT NOT NULL, day TEXT NOT NULL,
  PRIMARY KEY(eventId, kind, day)
)`);

export function isDisabled(plan: ReminderOccurrence) {
  return !!db.prepare("SELECT 1 FROM disabled_reminders WHERE eventId=? AND kind=? AND day=?")
    .get(plan.eventId, plan.kind, reminderDay(plan));
}

export function setDisabled(plan: ReminderOccurrence, disabled: boolean) {
  db.exec("BEGIN IMMEDIATE");
  try {
    if (+plan.start <= Date.now()) throw Error("The session has already started.");
    const attempted = db.prepare("SELECT 1 FROM deliveries WHERE eventId=? AND kind=?")
      .get(plan.eventId, plan.kind);
    if (attempted) throw Error("Already attempted. Check Sent & status.");
    const args = [plan.eventId, plan.kind, reminderDay(plan)];
    if (disabled) {
      db.prepare("INSERT OR IGNORE INTO disabled_reminders VALUES (?, ?, ?)").run(...args);
    } else {
      db.prepare("DELETE FROM disabled_reminders WHERE eventId=? AND kind=? AND day=?").run(...args);
    }
    record("REMINDER", disabled ? "One dated reminder disabled" : "One dated reminder enabled");
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
