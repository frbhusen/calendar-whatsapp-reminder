import "./dashboard-client.js";
import { record } from "./activity.js";
import { upcoming } from "./plans.js";

async function preview() {
  const plans = await upcoming();
  record("PREVIEW", `${plans.length} candidate reminders · dry run`);
  console.log(`Preview only. ${plans.length} candidate reminder(s). ${plans.filter(plan => plan.group && !plan.disabled).length} mapped and enabled. ${plans.filter(plan => plan.disabled).length} disabled.`);
  if (process.argv.includes("--show-details")) console.table(plans.map(plan => ({
    title: plan.title,
    at: plan.at.toLocaleString("en-GB", { timeZone: "Asia/Damascus" }),
    kind: plan.kind,
    disabled: plan.disabled,
    message: plan.message,
  })));
}

preview().catch(() => {
  record("ERROR", "Calendar preview failed");
  console.error("Could not read the calendar and build a reminder preview.");
  process.exitCode = 1;
});
