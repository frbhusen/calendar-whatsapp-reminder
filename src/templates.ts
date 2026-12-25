import { readFileSync } from "node:fs";

const templates = JSON.parse(readFileSync("templates.json", "utf8"));

export function reminderMessage(kind: "morning" | "pre-session", start: Date, language: "ar" | "en" = "ar"): string {
  return renderTime(templates[language][kind], start, language);
}

export function renderTime(body: string, start: Date, language: "ar" | "en" = "ar"): string {
  const clock = new Intl.DateTimeFormat(language === "ar" ? "ar-SY" : "en-US", {
    timeZone: "Europe/Berlin",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  const time = clock.format(start);
  return body.replaceAll("{time}", time);
}
