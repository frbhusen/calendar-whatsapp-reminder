import "./dashboard-client.js";
import { spawnSync } from "node:child_process";
import { recent, record } from "./activity.js";

const screen = process.stdout;
const clock = (timeZone: string) => new Intl.DateTimeFormat("en-GB", { timeZone, timeStyle: "medium" });
const damascus = clock("Asia/Damascus");
const berlin = clock("Europe/Berlin");
const colors: Record<string, number> = {
  DELIVERED: 82, ERROR: 203, UNCONFIRMED: 215, SENDING: 221, SUBMITTED: 117,
  PREVIEW: 141, CALENDAR: 81, WHATSAPP: 84, GROUPS: 121, MONITOR: 244,
};
function tint(text: string, color: number) {
  return `\x1b[38;5;${color}m${text}\x1b[0m`;
}

function draw() {
  const width = Math.min(110, Math.max(20, (screen.columns || 80) - 3));
  const rows = screen.rows || 24;
  const line = tint("─".repeat(width), 239);
  const now = new Date();
  const body = [
    tint("●  SESSION REMINDERS", 86) + tint(process.env.SSH_CONNECTION ? "    /    SERVER ACTIVITY" : "    /    LOCAL ACTIVITY", 249),
    line,
    tint("Damascus  ", 246) + damascus.format(now) + tint("    Germany & Netherlands  ", 246) + berlin.format(now),
    line,
    tint("TIME       EVENT         DETAILS", 246),
  ];
  for (const event of recent(Math.max(1, rows - 9))) {
    const kind = String(event.kind);
    const detail = event.messageId ? "ID " + event.messageId : String(event.detail);
    body.push(tint(damascus.format(Number(event.time)), 248) + "   " +
      tint(kind.padEnd(14), colors[kind] ?? 255) + detail.slice(0, Math.max(0, width - 25)));
  }
  body.push(line, tint("[M] Messages   [N] Write   [E] Edit sent   [R] Drafts   [Q] Quit", 246));
  screen.write("\x1b[H" + body.map(row => " " + row + "\x1b[K").join("\r\n") + "\x1b[J");
}

record("MONITOR", "Activity dashboard opened");
screen.write("\x1b[?1049h\x1b[?25l");
process.on("exit", () => screen.write("\x1b[?25h\x1b[?1049l"));
process.on("SIGINT", () => process.exit(0));
process.on("SIGTERM", () => process.exit(0));
if (process.stdin.isTTY) {
  const keyboard = process.stdin;
  keyboard.setRawMode(true);
  keyboard.resume();
  process.on("exit", () => keyboard.setRawMode(false));
  function handleKey(chunk: Buffer) {
    const key = chunk.toString().toLowerCase();
    if (key === "q" || key === "\x03") process.exit(0);
    if (!["m", "n", "e", "r"].includes(key)) return;
    keyboard.pause();
    keyboard.setRawMode(false);
    screen.write("\x1b[2J\x1b[H\x1b[?25h");
    spawnSync(process.execPath, ["--disable-warning=ExperimentalWarning", key === "m" ? "dist/messages.js" : "dist/composer.js", key], {stdio:"inherit"});
    keyboard.setRawMode(true);
    keyboard.resume();
    screen.write("\x1b[?25l");
    draw();
  }
  keyboard.on("data", handleKey);
  if (process.argv.includes("--messages")) handleKey(Buffer.from("m"));
}
draw();
setInterval(draw, 1000);
