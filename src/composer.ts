import "./dashboard-client.js";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { direct, history } from "./direct.js";
import { upcoming, saveDraft } from "./plans.js";
import { renderTime } from "./templates.js";

const input = createInterface({input:stdin, output:stdout});
const ask = async (label: string) => (await input.question(label)).trim();
const clean = (value: string) => value.replace(/[\x00-\x09\x0b-\x1f\x7f-\x9f]/g,"");
const date = (time: Date) => time.toLocaleString("en-GB", {timeZone:"Asia/Damascus", dateStyle:"short", timeStyle:"short"});

async function compose() {
  const mode = process.argv[2];
  console.log("Enter a blank answer to cancel. Use \\n for a line break.");
  if (mode === "r") {
    const plans = await upcoming();
    console.log("Upcoming reminders · Damascus send times");
    plans.forEach((plan,i) => console.log(i+1, date(plan.at), plan.kind, plan.disabled ? "[OFF]" : "", clean(plan.title), plan.custom ? "✎" : ""));
    if (!plans.length) return;
    const plan = plans[Number(await ask("Reminder number > ")) - 1];
    if (!plan) return;
    console.log(clean(plan.message) || "(No default text yet)");
    const body = clean(await ask("New text ({time} for European time, /reset for default) > ")).replaceAll("\\n","\n");
    if (!body) return;
    console.log(renderTime(body,plan.start));
    if (await ask("Type SAVE to update this occurrence > ") === "SAVE") {
      saveDraft(plan, body);
      console.log("Saved for this occurrence.");
    }
    return;
  }
  let previous: ReturnType<typeof history>[number] | undefined;
  let number = "";
  if (mode === "e") {
    const rows = history();
    if (!rows.length) return console.log("No direct messages recorded by this composer yet.");
    rows.forEach((row,i) => console.log(i+1, date(new Date(Number(row.created))),row.status,
      String(row.jid).split("@")[0],clean(String(row.body)).slice(0,90)));
    previous = rows[Number(await ask("Message number > ")) - 1];
    if (!previous) return;
    if (previous.status !== "DELIVERED") return console.log("Only confirmed deliveries can be edited here.");
    number = String(previous.jid).split("@")[0];
    console.log(clean(String(previous.body)));
  } else if (mode === "n") {
    number = (await ask("Direct WhatsApp number with country code > ")).replace(/[ -]/g,"").replace(/^\+/,"");
    if (!/^[1-9]\d{7,14}$/.test(number)) return;
  } else return;
  const text = clean(await ask("Message > ")).replaceAll("\\n","\n");
  if (!text) return;
  const action = previous ? "EDIT" : "SEND";
  console.log(`LIVE ${action} · +${number}\n${text}`);
  if (await ask(`Type ${action} to confirm > `) !== action) return;
  console.log("Waiting for WhatsApp receipt…");
  console.log(await direct(number, text, previous));
}

try {
  await compose();
} catch {
  console.error("Could not complete the operation. Check the activity log before retrying.");
} finally {
  await ask("Enter to return to dashboard ").catch(() => {});
  input.close();
  process.exit(0);
}
