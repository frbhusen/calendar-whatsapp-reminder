import { isDisabled } from "./reminder-controls.js";
import { mapping } from "./mappings.js";
import { db, record } from "./activity.js";
import { listCalendarEvents, type CalendarEvent } from "./calendar.js";
import { reminderTimes } from "./schedule.js";
import { reminderMessage, renderTime } from "./templates.js";

db.exec(`CREATE TABLE IF NOT EXISTS drafts (
  eventId TEXT, kind TEXT, body TEXT NOT NULL, PRIMARY KEY(eventId, kind)
)`);

export async function upcoming(now = new Date(), days = 7, includeOverdue = false) {
  const events = await listCalendarEvents(now, new Date(+now + days * 86400000));
  return planEvents(events, now, includeOverdue);
}

export function planEvents(events: CalendarEvent[], now: Date, includeOverdue: boolean) {
  const lookup = db.prepare("SELECT body FROM drafts WHERE eventId=? AND kind=?");
  return events.flatMap(event => {
    const start = new Date(event.start!.dateTime!);
    if (start <= now) return [];
    const group = mapping(event.summary!);
    return reminderTimes(start, group?.morning).filter(r => includeOverdue || r.at > now).map(({ at, kind }) => {
      const draft = lookup.get(event.id, kind)?.body;
      const message = typeof draft === "string" ? renderTime(draft, start, group?.language)
        : reminderMessage(kind, start, group?.language);
      const disabled = isDisabled({eventId:event.id,kind,at,start});
      return { disabled, group, eventId: event.id, title: event.summary!, start, at, kind, message, custom: !!draft };
    });
  }).sort((a, b) => +a.at - +b.at || +a.start - +b.start);
}

export function saveDraft(plan: Awaited<ReturnType<typeof upcoming>>[number], body: string) {
  if (+plan.at <= Date.now()) throw new Error("Reminder time has passed.");
  if (body === "/reset") {
    db.prepare("DELETE FROM drafts WHERE eventId=? AND kind=?").run(plan.eventId, plan.kind);
  } else {
    db.prepare("INSERT OR REPLACE INTO drafts VALUES (?, ?, ?)").run(plan.eventId, plan.kind, body);
  }
  record("DRAFT", body === "/reset" ? "Default restored" : "One scheduled message updated");
}
