// A proposal never grants ownership. All writes run inside the board transaction.
export function coordination({db,run,get,all,check,now}){
 db.exec(`
 CREATE TABLE IF NOT EXISTS created_cards(actor TEXT REFERENCES people(id) ON DELETE CASCADE,
 request TEXT, fingerprint TEXT, card TEXT REFERENCES cards(id) ON DELETE CASCADE, PRIMARY KEY(actor,request));
 CREATE TABLE IF NOT EXISTS effort(card TEXT PRIMARY KEY REFERENCES cards(id) ON DELETE CASCADE,
 minutes INTEGER NOT NULL,travel INTEGER NOT NULL,atTime TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS proposals(card TEXT PRIMARY KEY REFERENCES cards(id) ON DELETE CASCADE,
 sender TEXT REFERENCES people(id) ON DELETE CASCADE,recipient TEXT REFERENCES people(id) ON DELETE CASCADE,
 untilMs INTEGER NOT NULL,status TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS responseDue ON proposals(status,untilMs);
 CREATE TRIGGER IF NOT EXISTS suspendOffers AFTER INSERT ON suspended BEGIN
 UPDATE cards SET rev=rev+1 WHERE id IN (SELECT card FROM proposals WHERE sender=NEW.person OR recipient=NEW.person);
 DELETE FROM proposals WHERE sender=NEW.person OR recipient=NEW.person;
 END;
 CREATE TRIGGER IF NOT EXISTS removeOffers BEFORE DELETE ON people BEGIN
 UPDATE cards SET rev=rev+1 WHERE id IN (SELECT card FROM proposals WHERE sender=OLD.id OR recipient=OLD.id);
 END;`)
 function expire(f){
  const t=now()
  run("UPDATE cards SET rev=rev+1 WHERE family=? AND id IN (SELECT card FROM proposals WHERE status='waiting' AND untilMs<=?)",f,t)
  run("UPDATE proposals SET status='expired' WHERE status='waiting' AND untilMs<=? AND card IN (SELECT id FROM cards WHERE family=?)",t,f)
 }
 function effort(id,{minutes=30,travel=0,atTime=''}) {
  check(Number.isInteger(minutes)&&minutes>0&&minutes<=1440&&Number.isInteger(travel)&&travel>=0&&travel<=720)
  check(typeof atTime==='string'&&(!atTime||/^([01]\d|2[0-3]):[0-5]\d$/.test(atTime)))
  run('INSERT OR REPLACE INTO effort VALUES(?,?,?,?)',id,minutes,travel,atTime)
 }
 function invite(id,me,to,until=now()+86400000){
  check(to!==me.id&&get("SELECT id FROM active WHERE id=? AND family=? AND role IN ('owner','member')",to,me.family),409)
  check(Number.isSafeInteger(until)&&until>now()&&until<=now()+7*86400000)
  run("INSERT OR REPLACE INTO proposals VALUES(?,?,?,?,'waiting')",id,me.id,to,until)
 }
 const query=`SELECT c.id,c.kind,c.title,c.day,c.who,c.ingredients,c.done,c.author,c.rev,
 coalesce(e.minutes,30) minutes,coalesce(e.travel,0) travel,coalesce(e.atTime,'') atTime,
 p.sender,p.recipient,p.untilMs,p.status FROM cards c LEFT JOIN effort e ON e.card=c.id
 LEFT JOIN proposals p ON p.card=c.id WHERE c.family=? ORDER BY c.rowid DESC`
 function change(me,v,action){
  check(v.actor===me.id&&me.role!=='reader',403)
  const c=get("SELECT * FROM cards WHERE family=? AND id=? AND kind IN ('task','buy')",me.family,v.id)
  check(c,404);check(!c.done&&v.rev===c.rev,409)
  const p=get('SELECT * FROM proposals WHERE card=?',c.id)
  const manage=me.role==='owner'||me.id===c.author
  if(action==='offer'){
   check(manage,403);check(!c.who&&p?.status!=='waiting',409)
   invite(c.id,me,v.to,v.until)
  }else if(action==='reschedule'){
   check(manage||me.id===c.who,403);check(c.kind==='task'&&(!c.who||me.id===c.who),409)
   check(typeof v.day==='string'&&/^\d{4}-\d\d-\d\d$/.test(v.day)&&Number.isFinite(Date.parse(v.day))&&new Date(v.day).toISOString().slice(0,10)===v.day)
   effort(c.id,v)
   run('UPDATE cards SET day=? WHERE id=?',v.day,c.id)
   run('DELETE FROM proposals WHERE card=?',c.id)
  }else{
   check(!c.who&&p?.status==='waiting'&&p.untilMs>now(),409)
   check(action==='cancelOffer'?me.id===p.sender||me.role==='owner':me.id===p.recipient,403)
   if(action==='accept'){
    run('UPDATE cards SET who=? WHERE id=?',me.id,c.id)
    run('DELETE FROM proposals WHERE card=?',c.id)
   }else run('UPDATE proposals SET status=? WHERE card=?',action==='decline'?'declined':'cancelled',c.id)
  }
  run('UPDATE cards SET rev=rev+1 WHERE id=?',c.id)
  return {}
 }
 return {invite,effort,expire,change,cards:f=>all(query,f)}
}
