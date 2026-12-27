import "./dashboard-client.js";
import { db } from "./activity.js";
import "./mappings.js";
import { reminderTimes } from "./schedule.js";

const [action, ...args] = process.argv.slice(2);
if (action === "list") {
  console.table(db.prepare("SELECT rowid,title,name,confirmed,morning,language FROM mappings ORDER BY rowid").all());
} else if (action === "configure" && args.length === 3) {
  const [id, morning, language] = args;
  reminderTimes(new Date(),morning);
  if (!["ar","en"].includes(language)) throw Error("Choose ar or en");
  const result = db.prepare(`UPDATE mappings SET morning=?,language=?
    WHERE confirmed=1 AND jid=(SELECT jid FROM mappings WHERE rowid=? AND confirmed=1)`).run(morning,language,id);
  if (!result.changes) throw Error("Unknown confirmed mapping");
} else if (["confirm","disable"].includes(action) && args.length) {
  db.exec("BEGIN IMMEDIATE");
  try {
    for (const id of args) {
      if (!/^[1-9]\d*$/.test(id)) throw Error("Expected numeric mapping ID");
      const result = db.prepare("UPDATE mappings SET confirmed=? WHERE rowid=? AND jid LIKE '%@g.us'")
        .run(action === "confirm" ? 1 : 0,id);
      if (!result.changes) throw Error("Unknown mapping");
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
} else {
  throw Error("Use list, confirm IDs, disable IDs, or configure ID HH:MM ar|en");
}
