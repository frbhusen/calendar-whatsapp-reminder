import { record } from "./activity.js";
import { readFile } from "node:fs/promises";
import { OAuth2Client } from "google-auth-library";
import { isTeachingTitle } from "./matching.js";

export interface CalendarEvent {
  id: string;
  summary?: string;
  status?: string;
  recurringEventId?: string;
  originalStartTime?: { dateTime?: string; date?: string };
  start?: { dateTime?: string; date?: string };
}

interface CalendarPage {
  items?: CalendarEvent[];
  nextPageToken?: string;
}

export async function listCalendarEvents(from: Date, until: Date): Promise<CalendarEvent[]> {
  const [config, token] = await Promise.all([
    readFile("secrets/google-client.json", "utf8"),
    readFile("secrets/google-token.json", "utf8"),
  ]);
  const { installed } = JSON.parse(config);
  const client = new OAuth2Client(installed.client_id, installed.client_secret);
  client.setCredentials(JSON.parse(token));

  const events: CalendarEvent[] = [];
  let pageToken: string | undefined;
  do {
    const { data } = await client.request<CalendarPage>({
      url: "https://www.googleapis.com/calendar/v3/calendars/primary/events",
      params: {
        timeMin: from.toISOString(),
        timeMax: until.toISOString(),
        singleEvents: true,
        showDeleted: false,
        fields: "nextPageToken,items(id,summary,status,recurringEventId,originalStartTime,start)",
        ...(pageToken && { pageToken }),
      },
      timeout: 15_000,
    });
    events.push(...(data.items ?? []));
    pageToken = data.nextPageToken;
  } while (pageToken);

  const sessions = events.filter(event =>
    event.status !== "cancelled" &&
    event.start?.dateTime &&
    event.summary !== undefined &&
    isTeachingTitle(event.summary),
  );
  if (!process.argv.includes("--worker")) record("CALENDAR", `${sessions.length} teaching sessions found`);
  return sessions;
}
