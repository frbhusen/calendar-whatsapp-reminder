import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";

const db = new DatabaseSync(":memory:");
try {
  db.exec("CREATE TABLE probe (value INTEGER NOT NULL)");
  db.prepare("INSERT INTO probe VALUES (?)").run(42);
  assert.equal(db.prepare("SELECT value FROM probe").get()?.value, 42);

  const localHour = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Damascus",
    hour: "2-digit",
    hourCycle: "h23",
  }).format(new Date("2026-12-26T09:00:00Z"));
  assert.equal(localHour, "12");
  console.log("SQLite read/write and Damascus timezone checks passed.");
} finally {
  db.close();
}
