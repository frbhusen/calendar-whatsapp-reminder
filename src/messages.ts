import { db } from "./activity.js";
import "./delivery.js";
import wrap from "wrap-ansi";
import { emitKeypressEvents, type Key } from "node:readline";
import "./direct.js";
function history() {
  return db.prepare(`SELECT id, created, body, status, original, '+' || substr(jid,1,instr(jid,'@')-1) AS recipient, 'Direct message' AS category FROM outgoing
    UNION ALL SELECT id, created, body, status, NULL, name, kind FROM deliveries ORDER BY created DESC LIMIT 50`).all();
}
import { upcoming } from "./plans.js";

const {stdin, stdout} = process;
const time = (date: Date, timeZone = "Asia/Damascus") => date.toLocaleString("en-GB", {
  timeZone, day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit"
});
const clean = (text: string) => text.replace(/[\x00-\x09\x0b-\x1f\x7f-\x9f]/g, "");
const color = (code: number, text: string) => `\x1b[38;5;${code}m${text}\x1b[0m`;
let plans: Awaited<ReturnType<typeof upcoming>> = [];
let sent = history();
let tab: "planned" | "sent" = "planned";
const position = {planned: 0, sent: 0};
let scroll = 0;
let loading = false;
let failed = false;

const localDay = new Intl.DateTimeFormat("en-CA", {timeZone:"Asia/Damascus"});
const dayLabel = new Intl.DateTimeFormat("en-GB", {
  timeZone:"Asia/Damascus", weekday:"short", day:"numeric", month:"short",
});
let today = new Date();
let dayOffset = 0;
const dayCount = 7;

function draw() {
  const width = Math.max(20, stdout.columns - 5);
  const height = Math.max(1, stdout.rows - 6);
  const planned = tab === "planned";
  const day = new Date(+today + dayOffset * 86400000);
  const daily = plans.filter(plan => localDay.format(plan.at) === localDay.format(day));
  const size = planned ? daily.length : sent.length;
  const index = position[tab] = Math.min(position[tab], Math.max(0, size - 1));
  const lines: string[] = [];
  const top: string[] = [];
  function add(text: string, tint = 252) {
    for (const row of wrap(clean(text), width, {hard:true, trim:false}).split("\n")) {
      lines.push(color(tint, row));
    }
  }
  if (planned) {
    const label = dayOffset === 0 ? "Today" : dayOffset === 1 ? "Tomorrow" : "Day " + (dayOffset+1);
    top.push(color(86, label + " · " + dayLabel.format(day)) + color(246, "   /   Damascus"));
  }
  if (planned && loading) add("Reading calendar…");
  else if (planned && failed) add("Calendar unavailable. Press F to retry.", 215);
  else if (!size) add(planned ? "No upcoming reminders for this day." : "No messages recorded by the composer yet.");
  else if (planned) {
    const count = Math.min(size, Math.max(1, height - 8));
    const first = Math.max(0, Math.min(index - Math.floor(count / 2), size - count));
    top.push(color(239, "─".repeat(width)));
    daily.slice(first, first + count).forEach((item, offset) => {
      const active = first + offset === index;
      const label = item.kind === "morning" ? "Morning" : "−10 min";
      const title = wrap(clean(item.title).replaceAll("\n", " "), Math.max(5, width - 22), {hard:true}).split("\n")[0];
      const row = `${active ? "▸" : " "} ${time(item.at).slice(-5)}   ${label}   ${title}${item.custom ? " ✎" : ""}`;
      top.push(color(active ? 86 : 250, row));
    });
    top.push(color(239, "─".repeat(width)));
    const plan = daily[index];
    add(plan.group ? plan.title + " → " + plan.group.name : plan.title + " · Unconfirmed", 86);
    add(`Class   ${time(plan.start, "Europe/Berlin")}   Germany & Netherlands`, 246);
    add("");
    add(plan.message, 121);
  } else {
    const row = sent[index];
    add(`${row.recipient} · ${row.original ? "Edit" : row.category}`, 86);
    add(`${time(new Date(Number(row.created)))}   Damascus · ${row.status}`, row.status === "DELIVERED" ? 121 : 215);
    add(`ID  ${row.id}`, 246);
    add("─".repeat(width), 239);
    add(String(row.body), 121);
  }
  const available = Math.max(1, height - top.length);
  scroll = Math.max(0, Math.min(scroll, lines.length - available));
  const heading = color(planned ? 86 : 246, "[1] Upcoming") + "    " +
    color(planned ? 246 : 86, "[2] Sent & status") + "    " + (size ? `${index+1} / ${size}` : "");
  const content = [...top, ...lines.slice(scroll,scroll+available)];
  while (content.length < height) content.push("");
  const footer = planned
    ? "← → Day   ↑ ↓ Message   PgUp/Dn Text   F Refresh   Q Back"
    : "← → Browse   ↑ ↓ Scroll   F Refresh   Q Back";
  stdout.write("\x1b[H" + [heading, "", ...content, "", color(246,footer)].map(line => "  "+line+"\x1b[K").join("\r\n")+"\x1b[J");
}

async function refresh() {
  if (loading) return;
  today = new Date();
  sent = history();
  loading = true;
  draw();
  try {
    plans = await upcoming();
    failed = false;
  } catch {
    failed = true;
    plans = [];
  } finally {
    loading = false;
    draw();
  }
}

stdin.setRawMode(true);
stdout.write("\x1b[?25l");
emitKeypressEvents(stdin);
stdin.on("keypress", (_, key: Key) => {
  const name = key.name;
  if (name === "q" || name === "escape" || (key.ctrl && name === "c")) process.exit(0);
  if (name === "1") tab = "planned";
  if (name === "2") tab = "sent";
  if (name === "tab") tab = tab === "planned" ? "sent" : "planned";
  if (name === "f") void refresh();
  const horizontal = name === "right" ? 1 : name === "left" ? -1 : 0;
  const vertical = name === "down" ? 1 : name === "up" ? -1 : 0;
  if (name === "pageup" || name === "pagedown") {
    scroll += name === "pageup" ? -1 : 1;
  } else if (tab === "sent" && vertical) {
    scroll += vertical;
  } else {
    scroll = 0;
    if (tab === "planned") {
      const next = dayOffset + horizontal;
      if (horizontal && next >= 0 && next < dayCount) {
        dayOffset = next;
        position.planned = 0;
      }
      position.planned = Math.max(0, position.planned + vertical);
    } else {
      position.sent = Math.max(0, position.sent + horizontal);
    }
  }
  draw();
});
stdin.resume();
stdout.on("resize",draw);
void refresh();
