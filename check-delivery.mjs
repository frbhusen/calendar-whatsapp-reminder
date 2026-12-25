import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
const dir = process.argv[2] ?? mkdtempSync(join(tmpdir(), 'reminder-delivery-'));
process.chdir(dir);
const {db} = await import('./dist/activity.js');
const {mapping} = await import('./dist/mappings.js');
const {claim, due, status, deliveryText} = await import('./dist/delivery.js');
const now = Date.now();
const plan = {eventId:'instance-1', title:'Scratch 1', kind:'morning', start:new Date(now+3600000), at:new Date(now),message:'Test'};
if (process.argv[2]) {
  plan.group=mapping(plan.title);
  assert.equal(claim(plan,'owner','other',now),false);
  assert.equal(db.prepare('SELECT status FROM deliveries').get().status,'DELIVERED');
} else {
  assert.equal(claim(plan,'owner','x',now),false);
  db.exec("INSERT INTO mappings(title,jid,name,owner,confirmed) VALUES('Scratch 1','123@g.us','Scratch 1','owner',1)");
  plan.group=mapping(plan.title);
  assert.equal(due(plan,now-1),false);
  assert.equal(due(plan,now+60000),true);
  assert.equal(due(plan,now+3599999),true);
  assert.equal(due(plan,now+3600000),false);
  const late = {...plan,kind:'pre-session',start:new Date(now+600000),message:'خلال عشر دقائق'};
  assert.equal(deliveryText(late,now+300000),'خلال ٥ دقائق');
  assert.equal(deliveryText(late,now+500000),'خلال دقيقتين');
  assert.equal(deliveryText({...late,custom:true},now+300000),late.message);
  assert.equal(claim(plan,'wrong','x',now),false);
  assert.equal(claim(plan,'owner','first',now),true);
  status('first','DELIVERED');
  status('first','SUBMITTED');
  const retry=spawnSync(process.execPath,[process.argv[1],dir],{stdio:'inherit'});
  assert.equal(retry.status,0);
  assert.equal(claim({...plan,kind:'pre-session'},'owner','second',now),true);
  console.log("Restart, receipt, eligibility and duplicate checks passed");
}
