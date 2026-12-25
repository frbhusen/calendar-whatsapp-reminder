import { db } from "./activity.js";
import { suggestGroups, type WhatsAppGroup } from "./matching.js";

db.exec(`CREATE TABLE IF NOT EXISTS mappings (
 title TEXT PRIMARY KEY, jid TEXT NOT NULL, name TEXT NOT NULL, owner TEXT NOT NULL,
 morning TEXT NOT NULL DEFAULT '10:00', language TEXT NOT NULL DEFAULT 'ar',
 confirmed INTEGER NOT NULL DEFAULT 0
)`);

export function discover(titles:string[], groups:WhatsAppGroup[], owner:string) {
  const save = db.prepare(`INSERT INTO mappings(title,jid,name,owner) VALUES(?,?,?,?)
    ON CONFLICT(title) DO UPDATE SET jid=excluded.jid,name=excluded.name,owner=excluded.owner
    WHERE mappings.confirmed=0`);
  for (const title of titles) {
    const normal = suggestGroups(title, groups);
    const matches = normal.length ? normal : suggestGroups(title.replace(/\s*تعويض\s*$/u,""),groups);
    if (matches.length === 1) save.run(title,matches[0].id,matches[0].name,owner);
    else db.prepare("DELETE FROM mappings WHERE title=? AND confirmed=0").run(title);
    const row = db.prepare("SELECT rowid, name FROM mappings WHERE title=?").get(title);
    console.log(JSON.stringify([row?.rowid,title,row?.name]));
  }
}

export function mapping(title:string) {
  return db.prepare("SELECT * FROM mappings WHERE title=? AND confirmed=1").get(title) as
    {title:string; jid:string; name:string; owner:string; morning:string; language:"ar"|"en"} | undefined;
}
