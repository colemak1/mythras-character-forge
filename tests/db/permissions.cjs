// Multi-account permission tests on a real Postgres (PGlite).
// Runs the stand-in base schema (with supabase/baseline_schema.sql, the live
// base tables, at its include line), then every file in supabase/migrations/ in
// order, then acts as separate signed-in users through the same roles and
// auth.uid() the Supabase API uses:
//   A = GM of Red, B and C = Red players, D = GM of Blue, E = outsider.
// Covers D-S3 (display names only, signed in only) and, at database level,
// the Subsystem 8 multi-account plan in docs/campaign-cases-batch-1.md.
// Needs @electric-sql/pglite: CI installs it into .ci-deps; locally run
//   npm install --prefix .ci-deps @electric-sql/pglite@0.2.17
// then: node tests/db/permissions.cjs
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../..');
const {PGlite}=require(require.resolve('@electric-sql/pglite',{paths:[process.env.PGLITE_MODULES||path.join(root,'.ci-deps','node_modules'),root]}));
const U={A:'00000000-0000-4000-8000-00000000000a',B:'00000000-0000-4000-8000-00000000000b',C:'00000000-0000-4000-8000-00000000000c',
 D:'00000000-0000-4000-8000-00000000000d',E:'00000000-0000-4000-8000-00000000000e'};
const RED='10000000-0000-4000-8000-000000000001',BLUE='10000000-0000-4000-8000-000000000002';
const B1='20000000-0000-4000-8000-0000000000b1',C1='20000000-0000-4000-8000-0000000000c1';
let passed=0;
(async()=>{
const db=new PGlite();
const INCLUDE='-- @include supabase/baseline_schema.sql';
const base=fs.readFileSync(path.join(__dirname,'base-schema.sql'),'utf8');
assert(base.includes(INCLUDE),'base-schema.sql loads the baseline');
await db.exec(base.replace(INCLUDE,()=>fs.readFileSync(path.join(root,'supabase/baseline_schema.sql'),'utf8')));
const dir=path.join(root,'supabase/migrations');
for(const f of fs.readdirSync(dir).filter(n=>n.endsWith('.sql')).sort())await db.exec(fs.readFileSync(path.join(dir,f),'utf8'));
// Run one statement as a user (or signed out with who=null). Errors come back, not thrown.
async function as(who,sql,params=[]){
 try{return await db.transaction(async tx=>{
  await tx.exec('set local role '+(who?'authenticated':'anon'));
  await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[who?U[who]:'']);
  return {rows:(await tx.query(sql,params)).rows};
 });}catch(e){return {error:e.message};}
}
const test=async(n,fn)=>{await fn();passed++;console.log('PASS '+n);};
const denied=r=>{assert(r.error,'expected an error, got '+JSON.stringify(r.rows));return r.error;};
const ok=r=>{assert(!r.error,r.error);return r.rows;};
// Fixtures, as the database owner.
await db.exec(`
insert into auth.users(id) values ('${U.A}'),('${U.B}'),('${U.C}'),('${U.D}'),('${U.E}');
insert into profiles(id,display_name,created_at) values
 ('${U.A}','Gail','2026-01-01'),('${U.B}','Bram','2026-01-02'),('${U.C}','Cass','2026-01-03'),
 ('${U.D}','Dov','2026-01-04'),('${U.E}','Esk','2026-01-05');
insert into campaigns(id,name,dm_id,invite_code) values ('${RED}','Red','${U.A}','REDCODE'),('${BLUE}','Blue','${U.D}','BLUECODE');
insert into campaign_members values ('${RED}','${U.A}','dm'),('${RED}','${U.B}','player'),('${RED}','${U.C}','player'),('${BLUE}','${U.D}','dm');
select set_config('request.jwt.claim.sub','${U.B}',false);
insert into characters(id,owner_id,campaign_id,name,state) values ('${B1}','${U.B}','${RED}','Bram''s hero','{"inventory":[{"name":"Rope"}],"hp":10}');
select set_config('request.jwt.claim.sub','${U.C}',false);
insert into characters(id,owner_id,campaign_id,name,state) values ('${C1}','${U.C}','${RED}','Cass''s hero','{"inventory":[],"hp":8}');
select set_config('request.jwt.claim.sub','',false);
insert into campaign_gm_state(campaign_id,session_state) values ('${RED}','{"sessionNotes":"secret"}');
update campaigns set session_state='{"sessionNotes":"leak"}' where id='${RED}';`);

await test('D-S3 a signed-in outsider reads every display name, including people in no shared campaign',async()=>{
 const rows=ok(await as('E','select id,display_name from profiles order by display_name'));
 assert.deepEqual(rows.map(r=>r.display_name),['Bram','Cass','Dov','Esk','Gail']);
});
await test('D-S3 nobody reads another profile\'s private columns, not even with select *',async()=>{
 assert.match(denied(await as('E','select created_at from profiles')),/permission denied/);
 assert.match(denied(await as('E','select * from profiles')),/permission denied/);
 assert.match(denied(await as('B','select created_at from profiles where id=$1',[U.B])),/permission denied/,'only id and display_name are exposed');
});
await test('D-S3 signed-out visitors read nothing',async()=>{
 assert.match(denied(await as(null,'select id,display_name from profiles')),/permission denied/);
});
await test('D-S3 writes are unchanged: only your own profile, and the app\'s upsert still works',async()=>{
 assert.equal(ok(await as('E','update profiles set display_name=$1 where id=$2 returning id',['Hacked',U.B])).length,0);
 denied(await as('E','insert into profiles(id,display_name) values ($1,$2)',[U.B,'Fake']));
 denied(await as(null,'update profiles set display_name=$1',['x']));
 ok(await as('B','insert into profiles(id,display_name) values ($1,$2) on conflict (id) do update set display_name=excluded.display_name',[U.B,'Bram the Bold']));
 assert.equal(ok(await as('C','select display_name from profiles where id=$1',[U.B]))[0].display_name,'Bram the Bold');
 assert.equal((await db.query("select to_char(created_at,'YYYY-MM-DD') d from profiles where id=$1",[U.B])).rows[0].d,'2026-01-02','private data untouched');
});
await test('S8 step 1-2: GM notes are GM-only; the readable campaign row carries none',async()=>{
 assert.equal(ok(await as('A','select session_state from campaign_gm_state where campaign_id=$1',[RED])).length,1);
 for(const w of ['B','C','D'])assert.equal(ok(await as(w,'select * from campaign_gm_state')).length,0,w);
 assert.equal(ok(await as('B','select session_state from campaigns where id=$1',[RED]))[0].session_state,null);
});
await test('S8 step 3: a player can only put their character in a campaign they belong to',async()=>{
 assert.match(denied(await as('B','update characters set campaign_id=$1 where id=$2',[BLUE,B1])),/belong to/);
 ok(await as('B','update characters set campaign_id=null where id=$1',[B1]));
 ok(await as('B','update characters set campaign_id=$1 where id=$2',[RED,B1]));
});
await test('S8 step 4: only the campaign GM uses the GM character RPCs; inventory must be a list',async()=>{
 for(const w of ['C','D','E']){
  denied(await as(w,"select dm_update_character_inventory($1,'[]'::jsonb)",[B1]));
  denied(await as(w,'select dm_unassign_character($1)',[B1]));
 }
 ok(await as('A',`select dm_update_character_inventory($1,'[{"name":"Rope"},{"name":"Torch"}]'::jsonb)`,[B1]));
 denied(await as('A',`select dm_update_character_inventory($1,'{"name":"x"}'::jsonb)`,[B1]));
 assert.equal((await db.query('select state->$2 as hp from characters where id=$1',[B1,'hp'])).rows[0].hp,10,'only the inventory changed');
});
await test('S8 step 5-6: other accounts cannot change or delete a character, and outsiders see nothing of Red',async()=>{
 for(const w of ['A','C','D','E']){
  assert.equal(ok(await as(w,`update characters set state='{}'::jsonb where id=$1 returning id`,[B1])).length,0,w);
  assert.equal(ok(await as(w,'delete from characters where id=$1 returning id',[B1])).length,0,w);
 }
 for(const w of ['D','E']){
  assert.equal(ok(await as(w,'select * from campaigns where id=$1',[RED])).length,0,w);
  assert.equal(ok(await as(w,'select * from campaign_members where campaign_id=$1',[RED])).length,0,w);
  assert.equal(ok(await as(w,'select * from characters where campaign_id=$1',[RED])).length,0,w);
 }
 assert.equal(ok(await as('C','select id from characters where campaign_id=$1 order by id',[RED])).length,2,'members see the party');
});
await test('D-S2 the server sets the revision: state changes bump it, clients cannot set it, stale GM edits are refused',async()=>{
 const rev=async()=>(await db.query('select revision from characters where id=$1',[B1])).rows[0].revision;
 const r0=await rev();
 ok(await as('B',`update characters set state=jsonb_set(state,'{hp}','9'), revision=999 where id=$1`,[B1]));
 assert.equal(await rev(),r0+1);
 ok(await as('B','update characters set revision=0 where id=$1',[B1]));assert.equal(await rev(),r0+1,'a bare revision write changes nothing');
 assert.equal(ok(await as('B',`update characters set state='{"hp":1}' where id=$1 and revision=$2 returning id`,[B1,r0])).length,0,'a stale save writes nothing');
 assert.match(denied(await as('A',`select dm_update_character_inventory($1,'[]'::jsonb,$2::bigint)`,[B1,r0])),/conflict/);
 assert.equal(Number(ok(await as('A',`select dm_update_character_inventory($1,'[{"name":"Rope"}]'::jsonb,$2::bigint) as r`,[B1,r0+1]))[0].r),r0+2);
});
await test('S8 step 8 (D-S1): only the GM replaces the code; the old code stops working',async()=>{
 for(const w of ['B','D'])assert.match(denied(await as(w,'select rotate_campaign_invite($1)',[RED])),/Only the GM/);
 assert.equal(ok(await as('B','select invite_code from campaigns where id=$1',[RED]))[0].invite_code,'REDCODE','members still see the code');
 const code=ok(await as('A','select rotate_campaign_invite($1) as c',[RED]))[0].c;
 assert.notEqual(code,'REDCODE');
 assert.match(denied(await as('E','select * from join_campaign($1)',['REDCODE'])),/Invalid invite code/);
 assert.equal(ok(await as('E','select * from join_campaign($1)',[code.toLowerCase()]))[0].name,'Red');
 assert.equal(ok(await as('E','select role from campaign_members where campaign_id=$1 and user_id=$2',[RED,U.E]))[0].role,'player');
});
await test('S8 step 10 (D-S4): only the GM removes members; removed players keep their characters and lose access',async()=>{
 for(const w of ['B','C','D'])assert.match(denied(await as(w,'select dm_remove_member($1,$2)',[RED,U.E])),/Only the GM/);
 assert.match(denied(await as('A','select dm_remove_member($1,$2)',[RED,U.A])),/cannot remove themselves/);
 ok(await as('A','select dm_remove_member($1,$2)',[RED,U.C]));
 assert.equal(ok(await as('C','select id,campaign_id from characters where id=$1',[C1]))[0].campaign_id,null,'unassigned, still theirs');
 assert.equal(ok(await as('C','select * from campaigns where id=$1',[RED])).length,0);
 assert.equal(ok(await as('C','select * from characters where campaign_id=$1',[RED])).length,0);
});
await test('S8 step 10 (D-S4): only the GM hands over the campaign, to a member; GM notes follow',async()=>{
 for(const w of ['B','D'])assert.match(denied(await as(w,'select dm_transfer_campaign($1,$2)',[RED,U.B])),/Only the GM/);
 assert.match(denied(await as('A','select dm_transfer_campaign($1,$2)',[RED,U.D])),/must be a member/);
 ok(await as('A','select dm_transfer_campaign($1,$2)',[RED,U.B]));
 assert.equal(ok(await as('B','select session_state from campaign_gm_state where campaign_id=$1',[RED])).length,1);
 assert.equal(ok(await as('A','select * from campaign_gm_state')).length,0);
 assert.equal(ok(await as('A','select role from campaign_members where campaign_id=$1 and user_id=$2',[RED,U.A]))[0].role,'player');
 assert.match(denied(await as('A','select rotate_campaign_invite($1)',[RED])),/Only the GM/);
 assert.equal(ok(await as('A',"update campaigns set name='Mine' where id=$1 returning id",[RED])).length,0,'the old GM can no longer edit the campaign');
});
// AQ-10 co-GMs (docs/architecture/co-gms-20261130.md), on a fresh campaign:
// Green, owned by A; B becomes co-GM, C and E are players, D is an outsider.
const GREEN='10000000-0000-4000-8000-000000000003',GC='20000000-0000-4000-8000-0000000000c3',GE='20000000-0000-4000-8000-0000000000e3',GA='20000000-0000-4000-8000-0000000000a3';
await db.exec(`
insert into campaigns(id,name,dm_id,invite_code) values ('${GREEN}','Green','${U.A}','GREENCODE');
insert into campaign_members values ('${GREEN}','${U.A}','dm'),('${GREEN}','${U.B}','player'),('${GREEN}','${U.C}','player'),('${GREEN}','${U.E}','player');
select set_config('request.jwt.claim.sub','${U.C}',false);
insert into characters(id,owner_id,campaign_id,name,state) values ('${GC}','${U.C}','${GREEN}','Cass in Green','{"inventory":[],"hp":8}');
select set_config('request.jwt.claim.sub','${U.E}',false);
insert into characters(id,owner_id,campaign_id,name,state) values ('${GE}','${U.E}','${GREEN}','Esk in Green','{"inventory":[],"hp":9}');
select set_config('request.jwt.claim.sub','${U.A}',false);
insert into characters(id,owner_id,campaign_id,name,state) values ('${GA}','${U.A}','${GREEN}','Gail in Green','{"inventory":[],"hp":7}');
select set_config('request.jwt.claim.sub','',false);
insert into campaign_gm_state(campaign_id,session_state) values ('${GREEN}','{"sessionNotes":"green secret"}');`);
const SETROLE='select dm_set_member_role($1,$2,$3)';
const roleOf=async w=>(await db.query('select role from campaign_members where campaign_id=$1 and user_id=$2',[GREEN,U[w]])).rows[0]?.role;
const gmPowers=async(w,expectOk)=>{
 const chk=expectOk?ok:denied;
 const s=await as(w,'select session_state from campaign_gm_state where campaign_id=$1',[GREEN]);
 assert.equal(ok(s).length,expectOk?1:0,w+' GM state');
 const ins=await as(w,"insert into campaign_custom_content(campaign_id,type,name,data) values ($1,'weapon','Probe','{}') returning id",[GREEN]);
 chk(ins);
 assert.equal(ok(await as(w,"update campaigns set notes='probe' where id=$1 returning id",[GREEN])).length,expectOk?1:0,w+' campaign update');
 chk(await as(w,`select dm_update_character_inventory($1,'[]'::jsonb)`,[GA]));
};
await test('AQ-10 only the owner promotes and demotes; no other way to change a role',async()=>{
 for(const w of ['B','C','D'])assert.match(denied(await as(w,SETROLE,[GREEN,U.B,'co_gm'])),/Only the campaign owner/);
 assert.match(denied(await as('A',SETROLE,[GREEN,U.A,'player'])),/cannot change their own role/);
 for(const r of ['dm','admin',null])assert.match(denied(await as('A',SETROLE,[GREEN,U.B,r])),/Invalid role/);
 assert.match(denied(await as('A',SETROLE,[GREEN,U.D,'co_gm'])),/Member not found/);
 for(const w of ['B','C'])assert.equal(ok(await as(w,"update campaign_members set role='co_gm' where campaign_id=$1 and user_id=$2 returning user_id",[GREEN,U[w]])).length,0,w);
 assert.equal(await roleOf('B'),'player');
 ok(await as('A',SETROLE,[GREEN,U.B,'co_gm']));
 assert.equal(await roleOf('B'),'co_gm');
});
await test('AQ-10 a co-GM reads and writes GM notes; players and outsiders still cannot',async()=>{
 assert.equal(ok(await as('B','select session_state->>$2 as n from campaign_gm_state where campaign_id=$1',[GREEN,'sessionNotes']))[0].n,'green secret');
 assert.equal(ok(await as('B',`update campaign_gm_state set session_state='{"sessionNotes":"co-GM wrote"}' where campaign_id=$1 returning campaign_id`,[GREEN])).length,1);
 for(const w of ['C','D'])assert.equal(ok(await as(w,'select * from campaign_gm_state where campaign_id=$1',[GREEN])).length,0,w);
});
await test('AQ-10 a co-GM adds, changes and deletes homebrew; a player only reads it',async()=>{
 const id=ok(await as('B',"insert into campaign_custom_content(campaign_id,type,name,data) values ($1,'weapon','Lantern','{}') returning id",[GREEN]))[0].id;
 assert.equal(ok(await as('B',"update campaign_custom_content set name='Old lantern' where id=$1 returning id",[id])).length,1);
 assert.equal(ok(await as('C','select name from campaign_custom_content where id=$1',[id]))[0].name,'Old lantern');
 denied(await as('C',"insert into campaign_custom_content(campaign_id,type,name,data) values ($1,'weapon','Mine','{}')",[GREEN]));
 assert.equal(ok(await as('C',"update campaign_custom_content set name='x' where id=$1 returning id",[id])).length,0);
 assert.equal(ok(await as('C','delete from campaign_custom_content where id=$1 returning id',[id])).length,0);
 assert.equal(ok(await as('B','delete from campaign_custom_content where id=$1 returning id',[id])).length,1);
});
await test('AQ-10 a co-GM edits the campaign but cannot take it over or change the invite code',async()=>{
 assert.equal(ok(await as('B',`update campaigns set notes='From the co-GM', rules_settings='{"home":{"session":2}}' where id=$1 returning id`,[GREEN])).length,1);
 assert.match(denied(await as('B','update campaigns set dm_id=$2 where id=$1',[GREEN,U.B])),/Only the campaign owner/);
 assert.match(denied(await as('B',"update campaigns set invite_code='HACKED' where id=$1",[GREEN])),/Only the campaign owner/);
 const row=(await db.query('select dm_id,invite_code from campaigns where id=$1',[GREEN])).rows[0];
 assert.deepEqual([row.dm_id,row.invite_code],[U.A,'GREENCODE']);
 assert.equal(ok(await as('C',"update campaigns set notes='player' where id=$1 returning id",[GREEN])).length,0,'players still cannot');
});
await test('AQ-10 a co-GM sends gifts and unassigns characters through the RPCs only',async()=>{
 const rev=(await db.query('select revision from characters where id=$1',[GE])).rows[0].revision;
 assert.match(denied(await as('B',`select dm_update_character_inventory($1,'[]'::jsonb,$2::bigint)`,[GE,rev+5])),/conflict/);
 assert.equal(Number(ok(await as('B',`select dm_update_character_inventory($1,'[{"name":"Gift"}]'::jsonb,$2::bigint) as r`,[GE,rev]))[0].r),rev+1);
 assert.equal(ok(await as('B',`update characters set state='{}'::jsonb where id=$1 returning id`,[GE])).length,0);
 assert.equal(ok(await as('B','delete from characters where id=$1 returning id',[GE])).length,0);
 ok(await as('B','select dm_unassign_character($1)',[GE]));
 assert.equal((await db.query('select campaign_id from characters where id=$1',[GE])).rows[0].campaign_id,null);
 ok(await as('E','update characters set campaign_id=$1 where id=$2',[GREEN,GE]));
});
await test('AQ-10 owner-only actions stay owner-only for a co-GM',async()=>{
 assert.equal(ok(await as('B','delete from campaigns where id=$1 returning id',[GREEN])).length,0);
 assert.match(denied(await as('B','select rotate_campaign_invite($1)',[GREEN])),/Only the GM/);
 assert.match(denied(await as('B','select dm_transfer_campaign($1,$2)',[GREEN,U.C])),/Only the GM/);
 assert.match(denied(await as('B',SETROLE,[GREEN,U.C,'co_gm'])),/Only the campaign owner/);
});
await test('AQ-10 a co-GM removes players, never the owner or another co-GM',async()=>{
 ok(await as('A',SETROLE,[GREEN,U.E,'co_gm']));
 assert.match(denied(await as('B','select dm_remove_member($1,$2)',[GREEN,U.A])),/Only the campaign owner can remove a GM/);
 assert.match(denied(await as('B','select dm_remove_member($1,$2)',[GREEN,U.E])),/Only the campaign owner can remove a GM/);
 assert.equal(ok(await as('B','delete from campaign_members where campaign_id=$1 and user_id=$2 returning user_id',[GREEN,U.C])).length,0);
 ok(await as('B','select dm_remove_member($1,$2)',[GREEN,U.C]));
 assert.equal(await roleOf('C'),undefined);
 assert.equal((await db.query('select campaign_id from characters where id=$1',[GC])).rows[0].campaign_id,null,'unassigned, still theirs');
 ok(await as('A','select dm_remove_member($1,$2)',[GREEN,U.E]));
 assert.equal(await roleOf('E'),undefined,'the owner removes a co-GM');
});
await test('AQ-10 demoting a co-GM takes the GM powers away at once',async()=>{
 await gmPowers('B',true);
 ok(await as('A',SETROLE,[GREEN,U.B,'player']));
 await gmPowers('B',false);
 assert.match(denied(await as('B','select dm_unassign_character($1)',[GA])),/not the DM/);
});
await test('AQ-10 a co-GM can leave, and loses the GM powers when they do',async()=>{
 ok(await as('A',SETROLE,[GREEN,U.B,'co_gm']));
 assert.equal(ok(await as('B','delete from campaign_members where campaign_id=$1 and user_id=$2 returning user_id',[GREEN,U.B])).length,1);
 assert.equal(ok(await as('B','select * from campaign_gm_state where campaign_id=$1',[GREEN])).length,0);
 denied(await as('B',"insert into campaign_custom_content(campaign_id,type,name,data) values ($1,'weapon','x','{}')",[GREEN]));
 assert.match(denied(await as('B','select dm_remove_member($1,$2)',[GREEN,U.A])),/Only the GM/);
});
await test('AQ-10 the owner can hand the campaign to a co-GM',async()=>{
 await db.exec(`insert into campaign_members values ('${GREEN}','${U.B}','player')`);
 ok(await as('A',SETROLE,[GREEN,U.B,'co_gm']));
 ok(await as('A','select dm_transfer_campaign($1,$2)',[GREEN,U.B]));
 assert.equal((await db.query('select dm_id from campaigns where id=$1',[GREEN])).rows[0].dm_id,U.B);
 assert.equal(await roleOf('B'),'dm');assert.equal(await roleOf('A'),'player');
 assert.match(denied(await as('A',SETROLE,[GREEN,U.B,'player'])),/Only the campaign owner/);
 ok(await as('B','select rotate_campaign_invite($1)',[GREEN]));
});
// Site admin and site-wide Home settings (owner, 2026-11-10). E is made an admin.
await db.exec(`insert into site_admins(user_id) values ('${U.E}')`);
await test('Site settings: everyone, signed out too, reads the Home row',async()=>{
 for(const w of [null,'A','E'])assert.equal(ok(await as(w,"select id from site_settings")).length,1);
});
await test('Site settings: only an admin changes them, and only as themselves',async()=>{
 for(const w of ['A','B','D']){
  const r=await as(w,"update site_settings set home='{\"quote\":\"x\"}',updated_by=$1 where id='home' returning id",[U[w]]);
  assert(r.error||r.rows.length===0,w+' must not change site settings');
 }
 denied(await as(null,"update site_settings set home='{\"quote\":\"x\"}' where id='home' returning id"));
 denied(await as('E',"update site_settings set home='{\"quote\":\"x\"}',updated_by=$1 where id='home' returning id",[U.A]));
 assert.equal(ok(await as('E',"update site_settings set home='{\"quote\":\"Hello\"}',updated_by=$1 where id='home' returning id",[U.E])).length,1);
 assert.equal(ok(await as(null,"select home->>'quote' as q from site_settings"))[0].q,'Hello');
});
await test('Site settings: only a JPEG data URL is accepted as the picture; no new rows',async()=>{
 denied(await as('E',"update site_settings set hero_image='https://example.test/x.png',updated_by=$1 where id='home' returning id",[U.E]));
 assert.equal(ok(await as('E',"update site_settings set hero_image='data:image/jpeg;base64,AAAA',updated_by=$1 where id='home' returning id",[U.E])).length,1);
 denied(await as('E',"insert into site_settings(id) values ('other')"));
 denied(await as('E',"delete from site_settings"));
});
await test('Site admins: the list is unreadable and nobody joins it from the site; is_site_admin answers for yourself',async()=>{
 for(const w of [null,'A','E'])denied(await as(w,'select * from site_admins'));
 denied(await as('A',`insert into site_admins(user_id) values ('${U.A}')`));
 assert.equal(ok(await as('E','select is_site_admin() as a'))[0].a,true);
 assert.equal(ok(await as('A','select is_site_admin() as a'))[0].a,false);
 assert.equal(ok(await as(null,'select is_site_admin() as a'))[0].a,false);
});
// Pits fight reports (owner, 2026-11-14): anyone can send one, signed in or not; nobody reads them from the site.
const TOKEN='pits-export-test-token-0123456789abcdef0123456789';
await db.exec(`insert into pits_report_readers(token_sha256,label) values (encode(sha256(convert_to('${TOKEN}','UTF8')),'hex'),'test')`);
const REP="insert into pits_fight_reports(note,record,page,build,reporter) values ($1,$2,'experiments/practice-combat.html?stage=spring','abc',$3)";
await test('Pits reports: anyone sends one, signed out too; a signed-in sender is recorded as themselves only',async()=>{
 ok(await as(null,REP,['The parry went through his head','{"record":"pits-spring-1"}','Sam']));
 ok(await as('A',REP,['Trip looked wrong','{"record":"pits-spring-1"}',null]));
 denied(await as('A',`insert into pits_fight_reports(user_id,note,record) values ('${U.B}','x','{}')`));
 denied(await as(null,`insert into pits_fight_reports(user_id,note,record) values ('${U.B}','x','{}')`));
 assert.equal((await db.query(`select count(*)::int as n from pits_fight_reports where user_id='${U.A}'`)).rows[0].n,1);
});
await test('Pits reports: an empty note, a record that is not an object, a huge note or a long name is refused',async()=>{
 denied(await as(null,REP,['   ','{"record":"pits-spring-1"}',null]));
 denied(await as(null,REP,['x','[1,2]',null]));
 denied(await as(null,REP,['x'.repeat(4001),'{}',null]));
 denied(await as(null,REP,['x','{}','n'.repeat(61)]));
});
await test('Pits reports: nobody reads, changes or deletes one from the site',async()=>{
 for(const w of [null,'A','E']){
  denied(await as(w,'select note from pits_fight_reports'));
  denied(await as(w,"update pits_fight_reports set note='changed'"));
  denied(await as(w,'delete from pits_fight_reports'));
 }
});
await test('Pits reports: the export reads every report, with the typed name, only with the token; the readers stay hidden',async()=>{
 const rows=ok(await as(null,'select reporter,note from pits_reports_export($1)',[TOKEN]));
 assert.deepEqual(rows.map(r=>[r.reporter,r.note]),[['Sam','The parry went through his head'],[null,'Trip looked wrong']]);
 assert.match(denied(await as(null,'select * from pits_reports_export($1)',['wrong-token-wrong-token-wrong-token-xx'])),/not allowed/);
 assert.match(denied(await as('A','select * from pits_reports_export($1)',[null])),/not allowed/);
 for(const w of [null,'A','E'])denied(await as(w,'select * from pits_report_readers'));
 denied(await as('E',"insert into pits_report_readers(token_sha256) values (repeat('a',64))"));
});
await test('Pits reports: at most 200 a day across the site',async()=>{
 await db.exec(`insert into pits_fight_reports(note,record) select 'n'||g,'{}' from generate_series(1,198) g`);
 assert.match(denied(await as(null,REP,['one too many','{}',null])),/too many fight reports today/);
});
// AQ-12 secret psionics (docs/architecture/secret-psionics-20261201.md), on a fresh campaign:
// Violet, owned by A; E is co-GM, B and C are players, D is an outsider. The phrase is a test-only dummy.
const VIOLET='10000000-0000-4000-8000-000000000004',VB='20000000-0000-4000-8000-0000000000b4',VC='20000000-0000-4000-8000-0000000000c4';
const PHRASE='test-only dummy phrase';
await db.exec(`
insert into campaigns(id,name,dm_id,invite_code) values ('${VIOLET}','Violet','${U.A}','VIOLETCODE');
insert into campaign_members values ('${VIOLET}','${U.A}','dm'),('${VIOLET}','${U.E}','co_gm'),('${VIOLET}','${U.B}','player'),('${VIOLET}','${U.C}','player');
select set_config('request.jwt.claim.sub','${U.B}',false);
insert into characters(id,owner_id,campaign_id,name,state) values ('${VB}','${U.B}','${VIOLET}','Bram in Violet','{"concept":{"homeland":""}}');
select set_config('request.jwt.claim.sub','${U.C}',false);
insert into characters(id,owner_id,campaign_id,name,state) values ('${VC}','${U.C}','${VIOLET}','Cass in Violet','{}');
select set_config('request.jwt.claim.sub','',false);
select private.set_secret_unlock_phrase('psionics','${PHRASE}');`);
const UNLOCK='select check_secret_unlock($1) as ok';
const SECRET="insert into character_secret_data(character_id,data) values ($1,$2) on conflict (character_id) do update set data=excluded.data returning character_id";
await test('AQ-12 the stored phrase hash and the guess log are unreadable; only a salted hash is kept',async()=>{
 for(const w of [null,'A','B','E']){
  denied(await as(w,'select * from secret_unlock_keys'));
  denied(await as(w,'select * from secret_unlock_attempts'));
  denied(await as(w,"insert into secret_unlock_keys(feature_key,salt,phrase_hash) values ('psionics',repeat('a',16),repeat('b',64))"));
 }
 denied(await as('B',"select private.set_secret_unlock_phrase('psionics','mine now')"));
 const k=(await db.query("select salt,phrase_hash from secret_unlock_keys where feature_key='psionics'")).rows[0];
 assert.match(k.phrase_hash,/^[0-9a-f]{64}$/);assert(k.salt.length>=16);
 assert(!JSON.stringify(k).toLowerCase().includes('dummy'),'no plaintext stored');
});
await test('AQ-12 a wrong phrase answers false with no hint; signed out cannot ask',async()=>{
 denied(await as(null,UNLOCK,[PHRASE]));
 for(const guess of ['wrong phrase','','test-only dummy','x'.repeat(201)])
  assert.equal(ok(await as('B',UNLOCK,[guess]))[0].ok,false,guess);
 assert.equal(ok(await as('B','select * from user_secret_unlocks')).length,0);
});
await test('AQ-12 the right phrase (any case, extra spaces) unlocks Psionics for that account only',async()=>{
 assert.equal(ok(await as('B',UNLOCK,['  Test-Only   DUMMY phrase ']))[0].ok,true);
 assert.equal(ok(await as('B',UNLOCK,[PHRASE]))[0].ok,true,'asking again is fine');
 assert.deepEqual(ok(await as('B','select feature_key from user_secret_unlocks')).map(r=>r.feature_key),['psionics']);
 denied(await as('B',`insert into user_secret_unlocks(user_id,feature_key) values ('${U.C}','psionics')`));
 denied(await as('C',`insert into user_secret_unlocks(user_id,feature_key) values ('${U.C}','psionics')`));
 assert.equal(ok(await as('C','select * from user_secret_unlocks where user_id=$1',[U.C])).length,0);
});
await test('AQ-12 only an unlocked owner writes a character\'s psionics',async()=>{
 denied(await as('C',SECRET,[VC,'{"powers":[{"name":"Probe"}]}']));
 assert.equal(ok(await as('B',SECRET,[VB,'{"pct":40,"powers":[{"name":"Mind Touch"}]}'])).length,1);
 assert.equal(ok(await as('B',SECRET,[VB,'{"pct":45,"powers":[{"name":"Mind Touch"}]}'])).length,1,'an update');
 denied(await as('B',SECRET,[VC,'{"pct":1}']));
 assert.equal(ok(await as('B',"select data->>'pct' as p from character_secret_data where character_id=$1",[VB]))[0].p,'45');
 denied(await as('B',SECRET,[VB,'[1,2]']));
});
await test('AQ-12 the campaign owner and co-GMs read a player\'s psionics and unlock, but cannot change them',async()=>{
 for(const w of ['A','E']){
  assert.equal(ok(await as(w,"select data->>'pct' as p from character_secret_data where character_id=$1",[VB]))[0].p,'45',w);
  assert.equal(ok(await as(w,'select * from user_secret_unlocks where user_id=$1',[U.B])).length,1,w);
  assert.equal(ok(await as(w,`update character_secret_data set data='{}'::jsonb where character_id=$1 returning character_id`,[VB])).length,0,w);
  assert.equal(ok(await as(w,'delete from character_secret_data where character_id=$1 returning character_id',[VB])).length,0,w);
 }
});
await test('AQ-12 other players and outsiders see nothing of it',async()=>{
 for(const w of ['C','D',null]){
  const r1=await as(w,'select * from character_secret_data'),r2=await as(w,'select * from user_secret_unlocks');
  if(w===null){denied(r1);denied(r2);continue;}
  assert.equal(ok(r1).length,0,w);assert.equal(ok(r2).length,0,w);
 }
 assert.doesNotMatch(JSON.stringify(ok(await as('C','select state from characters where id=$1',[VB]))),/Mind Touch/);
});
await test('AQ-12 a GM stops seeing it once the character leaves the campaign',async()=>{
 ok(await as('A','select dm_unassign_character($1)',[VB]));
 assert.equal(ok(await as('E','select * from character_secret_data where character_id=$1',[VB])).length,0);
 assert.equal(ok(await as('B','select * from character_secret_data where character_id=$1',[VB])).length,1,'still the owner\'s');
});
await test('AQ-12 after 30 wrong guesses in an hour even the right phrase answers false',async()=>{
 for(let i=0;i<30;i++)assert.equal(ok(await as('D',UNLOCK,['guess '+i]))[0].ok,false);
 assert.equal(ok(await as('D',UNLOCK,[PHRASE]))[0].ok,false);
 assert.equal((await db.query('select count(*)::int as n from user_secret_unlocks where user_id=$1',[U.D])).rows[0].n,0);
 assert.equal(ok(await as('C',UNLOCK,[PHRASE]))[0].ok,true,'other accounts are not affected');
});
// AQ-13 campaign messaging (docs/architecture/messaging-20261201.md), on a fresh
// campaign: Indigo, owned by A; E is co-GM, B and C are players, D is an outsider.
const INDIGO='10000000-0000-4000-8000-000000000005';
await db.exec(`insert into campaigns(id,name,dm_id,invite_code) values ('${INDIGO}','Indigo','${U.A}','INDIGOCODE');
insert into campaign_members values ('${INDIGO}','${U.A}','dm'),('${INDIGO}','${U.E}','co_gm'),('${INDIGO}','${U.B}','player'),('${INDIGO}','${U.C}','player');`);
const DM='select create_dm_conversation($1,$2) as id',GROUP='select create_group_conversation($1,$2,$3::uuid[]) as id';
const SEND='insert into messages(conversation_id,sender_id,body) values ($1,$2,$3) returning id';
let BC,GRP;
await test('AQ-13 two players start a 1:1 conversation; asking again returns the same one',async()=>{
 BC=ok(await as('B',DM,[INDIGO,U.C]))[0].id;
 assert.equal(ok(await as('C',DM,[INDIGO,U.B]))[0].id,BC);
 assert.equal(ok(await as('B',SEND,[BC,U.B,'Meet at the gate'])).length,1);
 assert.equal(ok(await as('C',SEND,[BC,U.C,'Bring rope'])).length,1);
 for(const w of ['B','C'])assert.deepEqual(ok(await as(w,'select body from messages where conversation_id=$1 order by created_at,body',[BC])).map(r=>r.body).sort(),['Bring rope','Meet at the gate'],w);
});
await test('AQ-13 strict privacy: the campaign owner, a co-GM and an outsider see nothing of it and cannot write',async()=>{
 for(const w of ['A','E','D']){
  for(const t of ['conversations','conversation_members','messages'])assert.equal(ok(await as(w,'select * from '+t)).length,0,w+' '+t);
  denied(await as(w,SEND,[BC,U[w],'Let me in']));
  assert.equal(ok(await as(w,'select * from campaign_unread_counts($1)',[INDIGO])).length,0,w);
 }
 for(const t of ['conversations','conversation_members','messages'])denied(await as(null,'select * from '+t));
});
await test('AQ-13 a member cannot send as someone else, edit or delete messages, or add people directly',async()=>{
 denied(await as('B',SEND,[BC,U.C,'Forged']));
 denied(await as('B',`update messages set body='changed' where conversation_id=$1`,[BC]));
 denied(await as('B','delete from messages where conversation_id=$1',[BC]));
 denied(await as('B','insert into conversation_members(conversation_id,user_id) values ($1,$2)',[BC,U.A]));
 denied(await as('B',"insert into conversations(campaign_id,created_by) values ($1,$2)",[INDIGO,U.B]));
 assert.equal(ok(await as('B',`update conversations set name='x' where id=$1 returning id`,[BC])).length,0,'1:1 conversations have no name to change');
 denied(await as('B','select create_dm_conversation($1,$2)',[INDIGO,U.D]));
 denied(await as('D','select create_dm_conversation($1,$2)',[INDIGO,U.B]));
 denied(await as('B','select create_dm_conversation($1,$2)',[INDIGO,U.B]));
 denied(await as('B',`insert into messages(conversation_id,sender_id,body) values ($1,$2,'   ')`,[BC,U.B]));
});
await test('AQ-13 unread counts others\' messages since the last read; only your own read mark moves',async()=>{
 assert.equal(ok(await as('C','select unread from campaign_unread_counts($1) where conversation_id=$2',[INDIGO,BC]))[0].unread,1);
 ok(await as('C','select mark_conversation_read($1)',[BC]));
 assert.equal(ok(await as('C','select unread from campaign_unread_counts($1) where conversation_id=$2',[INDIGO,BC]))[0].unread,0);
 assert.equal(ok(await as('B',`update conversation_members set last_read_at=now()+interval '1 day' where conversation_id=$1 and user_id=$2 returning user_id`,[BC,U.C])).length,0,'not another member\'s');
 denied(await as('B',`update conversation_members set user_id=$2 where conversation_id=$1 and user_id=$3`,[BC,U.A,U.B]));
});
await test('AQ-13 a group chat: created with campaign members only, renamed by members, members added and removed',async()=>{
 denied(await as('B',GROUP,[INDIGO,'Plotters','{'+U.C+','+U.D+'}']));
 denied(await as('B',GROUP,[INDIGO,'   ','{'+U.C+'}']));
 denied(await as('D',GROUP,[INDIGO,'Spies','{'+U.B+'}']));
 GRP=ok(await as('B',GROUP,[INDIGO,'Plotters','{'+U.C+'}']))[0].id;
 assert.equal(ok(await as('C','select name from conversations where id=$1',[GRP]))[0].name,'Plotters');
 assert.equal(ok(await as('C',`update conversations set name='The Plot' where id=$1 returning id`,[GRP])).length,1);
 for(const w of ['A','E','D'])assert.equal(ok(await as(w,`update conversations set name='Mine' where id=$1 returning id`,[GRP])).length,0,w);
 denied(await as('C',`update conversations set campaign_id=$2 where id=$1`,[GRP,BLUE]));
 denied(await as('B','select manage_group_member($1,$2,$3)',[GRP,U.D,'add']));
 denied(await as('A','select manage_group_member($1,$2,$3)',[GRP,U.A,'add']),'a GM outside the group cannot add themselves');
 denied(await as('B','select manage_group_member($1,$2,$3)',[BC,U.A,'add']),'1:1 conversations never change members');
 ok(await as('B','select manage_group_member($1,$2,$3)',[GRP,U.E,'add']));
 ok(await as('E',SEND,[GRP,U.E,'Co-GM here, invited']));
 assert.equal(ok(await as('E','select * from messages where conversation_id=$1',[BC])).length,0,'still not the 1:1');
 ok(await as('C','select manage_group_member($1,$2,$3)',[GRP,U.E,'remove']));
 assert.equal(ok(await as('E','select * from messages where conversation_id=$1',[GRP])).length,0,'removed: reads nothing');
 denied(await as('E',SEND,[GRP,U.E,'Still here?']));
});
await test('AQ-13 leaving the campaign leaves its conversations; the last one out deletes a group',async()=>{
 ok(await as('C','delete from campaign_members where campaign_id=$1 and user_id=$2 returning user_id',[INDIGO,U.C]));
 for(const id of [BC,GRP])assert.equal(ok(await as('C','select * from messages where conversation_id=$1',[id])).length,0);
 assert.equal(ok(await as('B','select * from conversation_members where conversation_id=$1',[BC])).length,1,'B keeps the history');
 ok(await as('B','select manage_group_member($1,$2,$3)',[GRP,U.B,'remove']));
 assert.equal((await db.query('select count(*)::int as n from conversations where id=$1',[GRP])).rows[0].n,0);
});
console.log(passed+' database permission tests passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
