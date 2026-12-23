import {propose} from './balance.mjs'
export {propose}

export function rotationAPI({coord,db,run,get,all,tx,check,token}){
 db.exec(`CREATE TABLE IF NOT EXISTS availability(
 person TEXT REFERENCES people(id) ON DELETE CASCADE,day TEXT,capacity INTEGER,PRIMARY KEY(person,day));
 CREATE TABLE IF NOT EXISTS rotation_log(
 batch TEXT,actor TEXT REFERENCES people(id) ON DELETE CASCADE,card TEXT REFERENCES cards(id) ON DELETE CASCADE,
 rev INTEGER,PRIMARY KEY(batch,card));`)
 if(!all('PRAGMA table_info(availability)').some(c=>c.name==='budget'))db.exec('ALTER TABLE availability ADD COLUMN budget INTEGER NOT NULL DEFAULT 1440')
 function week(start){
  check(typeof start==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(start))
  const t=Date.parse(start)
  check(Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===start&&Math.abs(Date.now()-t)<2*86400000,409)
  return Array.from({length:7},(_,i)=>new Date(t+i*86400000).toISOString().slice(0,10))
 }
 return (act,me,v)=>tx(()=>{
  const f=me.family
  check(me.role!=='reader',403)
  check(v.actor===me.id,409)
  if(act==='unassignBatch'){
   check(me.role==='owner',403)
   const rows=all('SELECT card,l.rev FROM rotation_log l JOIN cards c ON c.id=l.card WHERE actor=? AND batch=? AND c.family=?',me.id,v.batch,f)
   check(rows.length,404)
   let removed=0
   for(const row of rows){
    const changed=run("UPDATE cards SET who='',rev=rev+1 WHERE id=? AND family=? AND rev=? AND done=0",row.card,f,row.rev).changes
    if(changed)run('DELETE FROM proposals WHERE card=?',row.card)
    removed+=changed
   }
   run('DELETE FROM rotation_log WHERE actor=? AND batch=?',me.id,v.batch)
   return {removed,kept:rows.length-removed}
  }
  const days=week(v.start)
  const availability=all("SELECT person,day,capacity,budget FROM availability JOIN active ON active.id=person WHERE family=? AND role!='reader' AND day BETWEEN ? AND ? ORDER BY day,person",f,days[0],days[6])
  const own=days.map(day=>availability.find(x=>x.day===day&&x.person===me.id)?.capacity||0)
  const budgets=days.map(day=>availability.find(x=>x.day===day&&x.person===me.id)?.budget??1440)
  if(act==='setAvailability'){
   const next=v.budgets??budgets
   check(Array.isArray(next)&&next.length===7&&next.every(n=>Number.isInteger(n)&&n>=1&&n<=1440))
   check(JSON.stringify(v.previousBudgets??Array(7).fill(1440))===JSON.stringify(budgets),409)
   check(Array.isArray(v.values)&&v.values.length===7&&v.values.every(n=>Number.isInteger(n)&&n>=0&&n<=5))
   check(JSON.stringify(v.previous)===JSON.stringify(own),409)
   run('DELETE FROM availability WHERE person=? AND day<=?',me.id,days[6])
   v.values.forEach((n,i)=>{if(n)run('INSERT INTO availability(person,day,capacity,budget) VALUES(?,?,?,?)',me.id,days[i],n,next[i])})
   return {}
  }
  const cards=coord.cards(f)
  const result=propose(cards,availability,days)
  if(act==='rotation')return {own,budgets,availability,...result}
  check(act==='assignBatch'&&me.role==='owner',403)
  check(Array.isArray(v.rows)&&v.rows.length>0&&v.rows.length<=50)
  const batch=token(),seen=new Set()
  for(const x of v.rows){
   const match=result.rows.find(r=>r.id===x.id&&r.rev===x.rev&&r.who===x.who)
   check(match&&!seen.has(x.id),409)
   seen.add(x.id)
   check(run("UPDATE cards SET who=?,rev=rev+1 WHERE family=? AND id=? AND rev=? AND who='' AND done=0",x.who===me.id?me.id:'',f,x.id,x.rev).changes===1,409)
   if(x.who!==me.id)coord.invite(x.id,me,x.who)
   run('DELETE FROM rotation_log WHERE card=?',x.id)
   run('INSERT INTO rotation_log VALUES(?,?,?,?)',batch,me.id,x.id,x.rev+1)
  }
  return {batch,count:seen.size}
 })
}
