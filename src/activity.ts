import { mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

process.umask(0o077);
mkdirSync("data", { recursive: true, mode: 0o700 });
export const db = new DatabaseSync("data/activity.sqlite");
db.exec(`
  PRAGMA busy_timeout = 3000;
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS activity (
    id INTEGER PRIMARY KEY,
    time INTEGER NOT NULL,
    kind TEXT NOT NULL,
    detail TEXT NOT NULL,
    messageId TEXT
  );
`);

const insert = db.prepare("INSERT INTO activity(time, kind, detail, messageId) VALUES (?, ?, ?, ?)");
export function record(kind: string, detail: string, messageId?: string) {
  insert.run(Date.now(), kind, detail, messageId ?? null);
}

export function recent(limit: number) {
  return db.prepare("SELECT * FROM activity ORDER BY id DESC LIMIT ?").all(limit);
}
