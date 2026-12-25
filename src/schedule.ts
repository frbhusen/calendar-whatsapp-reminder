const damascusDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Damascus",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const damascusClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Damascus",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const minute = 60_000;

export interface ReminderTime {
  kind: "morning" | "pre-session";
  at: Date;
}

export function reminderTimes(start: Date, morning = "10:00"): ReminderTime[] {
  if (!Number.isFinite(+start)) throw new Error("Invalid session start.");
  if (!/^(?:1[01]:[0-5]\d|12:00)$/.test(morning)) {
    throw new Error("Morning time must be between 10:00 and 12:00.");
  }

  const preSession = new Date(+start - 10 * minute);
  const day = damascusDay.format(start);
  const [hours, minutes] = morning.split(":").map(Number);
  const guess = Date.parse(`${day}T${morning}:00Z`);
  const [localHours, localMinutes] = damascusClock.format(guess).split(":").map(Number);
  const offset = (localHours * 60 + localMinutes) - (hours * 60 + minutes);
  const morningAt = new Date(guess - offset * minute);

  // Keep the ten-minute reminder when the morning alert would collide or arrive later.
  const reminders: ReminderTime[] = [];
  if (+morningAt <= +preSession - 10 * minute) {
    reminders.push({ kind: "morning", at: morningAt });
  }
  reminders.push({ kind: "pre-session", at: preSession });
  return reminders;
}
