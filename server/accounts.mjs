const normalize=s=>s.normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/\p{Cf}/gu,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
export function accounts({db,run,get,all,check,clean,tx,token,hash,limit,invite}){
 db.exec(`
 CREATE TABLE IF NOT EXISTS suspended(person TEXT PRIMARY KEY REFERENCES people(id) ON DELETE CASCADE);
 CREATE TABLE IF NOT EXISTS recovery(person TEXT PRIMARY KEY REFERENCES people(id) ON DELETE CASCADE,hash TEXT UNIQUE,expires INTEGER);
 CREATE TABLE IF NOT EXISTS filters(family TEXT PRIMARY KEY,words TEXT);
 CREATE VIEW IF NOT EXISTS active AS SELECT * FROM people WHERE id NOT IN (SELECT person FROM suspended);`)
 const words=f=>JSON.parse(get('SELECT words FROM filters WHERE family=?',f)?.words||'[]')
 function moderate(f,...texts){
  const rules=words(f)
  if(rules.length)for(const text of texts){
   const line=' '+normalize(text)+' '
   check(!rules.some(w=>line.includes(' '+normalize(w)+' ')),422)
  }
 }
 function unique(f,name,except=''){
  moderate(f,name)
  const key=s=>s.normalize('NFKC').toLowerCase().replace(/\p{Cf}/gu,'').replace(/\s+/g,' ').trim()
  check(key(name)&&!/[\p{Cc}\p{Cf}]/u.test(name),400)
  check(!all('SELECT name FROM people WHERE family=? AND id<>?',f,except).some(x=>key(x.name)===key(name)),409)
 }
 function issue(id,ttl=90*86400000){
  const code=token(),expires=Date.now()+ttl
  run('INSERT OR REPLACE INTO recovery VALUES(?,?,?)',id,hash(code),expires)
  return {code,expires}
 }
 function reset(id){
  for(const table of ['sessions','recovery','botlinks','botcodes']){
   if(get("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?",table))run('DELETE FROM '+table+' WHERE person=?',id)
  }
 }
 function lookup(code){
  const who=get('SELECT id,name FROM active JOIN recovery ON person=id WHERE hash=? AND expires>?',code,Date.now())
  check(who,403)
  return who
 }
 function info(me){
  const manager=['admin','owner'].includes(me.role)
  return {sessions:get('SELECT count(*) n FROM sessions WHERE person=? AND expires>?',me.id,Date.now()).n,
   hasRecovery:!!get('SELECT 1 FROM recovery WHERE person=? AND expires>?',me.id,Date.now()),
   blocked:manager?all('SELECT id,name,role FROM people JOIN suspended ON person=id WHERE family=?',me.family):[],
   words:me.role==='owner'?words(me.family):[]}
 }
 function manage(act,me,v,sid){
  const {family:f,id,role}=me
  check(v.actor===id,409)
  if(act==='rename'){
   const name=clean(v.name,32)
   unique(f,name,id);run('UPDATE people SET name=? WHERE id=?',name,id);return {}
  }
  if(act==='logoutOthers'){run('DELETE FROM sessions WHERE person=? AND hash<>?',id,sid);return {}}
  if(act==='recoveryCode'){limit('rc:'+id,4);return issue(id)}
  if(act==='revokeRecovery'){run('DELETE FROM recovery WHERE person=?',id);return {}}
  if(act==='inviteStaff'){
   check(role==='admin',403);limit('staff:'+id,8)
   return {code:invite(f,'support')}
  }
  if(act==='setWords'){
   check(role==='owner',403)
   check(Array.isArray(v.words)&&v.words.length<=30)
   const rules=[...new Set(v.words.map(w=>clean(w,40,2)))]
   check(rules.every(w=>normalize(w).length>=2))
   run('INSERT OR REPLACE INTO filters VALUES(?,?)',f,JSON.stringify(rules));return {}
  }
  check(['owner','admin'].includes(role),403)
  const target=get('SELECT role FROM people WHERE family=? AND id=?',f,v.id)
  check(target&&(role==='admin'?target.role==='support':['member','reader'].includes(target.role)),403)
  return tx(()=>{
   if(act==='ban'){
    run('INSERT OR IGNORE INTO suspended VALUES(?)',v.id);reset(v.id)
    run("UPDATE cards SET who='',rev=rev+1 WHERE family=? AND who=? AND done=0",f,v.id)
    if(target.role==='support')run("UPDATE tickets SET assigned=NULL,rev=rev+1 WHERE assigned=? AND status<>'closed'",v.id)
    run('DELETE FROM availability WHERE person=?',v.id)
   }else if(act==='unban')run('DELETE FROM suspended WHERE person=?',v.id)
   else check(false)
   return {}
  })
 }
 return {unique,moderate,issue,reset,lookup,info,manage}
}
