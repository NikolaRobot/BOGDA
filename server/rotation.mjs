// Only dated, unclaimed tasks enter a proposal. Limits are explicitly granted
// by each member for specific dates. Never infer availability from a blank day.
export function propose(cards,availability,days){
 const used=new Map(), week=new Map(), offers=new Map()
 for(const day of days)offers.set(day,[])
 for(const {person,day,capacity} of availability){
  if(offers.has(day)&&capacity>0)offers.get(day).push({person,capacity})
 }
 const open=[]
 for(const card of cards){
  if(card.kind!=='task'||!offers.has(card.day))continue
  if(!card.who){if(!card.done)open.push(card);continue}
  const key=card.day+card.who
  used.set(key,(used.get(key)||0)+1)
  week.set(card.who,(week.get(card.who)||0)+1)
 }
 const rows=[]
 for(const c of open.sort((a,b)=>a.day.localeCompare(b.day)||a.id.localeCompare(b.id))){
  const options=offers.get(c.day).map(p=>({...p,n:used.get(c.day+p.person)||0,w:week.get(p.person)||0}))
   .filter(p=>p.n<p.capacity).sort((a,b)=>a.w-b.w||a.n/a.capacity-b.n/b.capacity||a.person.localeCompare(b.person))
  if(!options.length)continue
  const {person,n,w,capacity}=options[0]
  rows.push({id:c.id,rev:c.rev,who:person,day:c.day,title:c.title,slot:n+1,capacity})
  used.set(c.day+person,n+1)
  week.set(person,w+1)
  if(rows.length===50)break
 }
 return {rows,remaining:open.length-rows.length}
}

export function rotationAPI({db,run,get,all,tx,check,token}){
 db.exec(`CREATE TABLE IF NOT EXISTS availability(
 person TEXT REFERENCES people(id) ON DELETE CASCADE,day TEXT,capacity INTEGER,PRIMARY KEY(person,day));
 CREATE TABLE IF NOT EXISTS rotation_log(
 batch TEXT,actor TEXT REFERENCES people(id) ON DELETE CASCADE,card TEXT REFERENCES cards(id) ON DELETE CASCADE,
 rev INTEGER,PRIMARY KEY(batch,card));`)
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
   for(const row of rows)removed+=run("UPDATE cards SET who='',rev=rev+1 WHERE id=? AND family=? AND rev=? AND done=0",row.card,f,row.rev).changes
   run('DELETE FROM rotation_log WHERE actor=? AND batch=?',me.id,v.batch)
   return {removed,kept:rows.length-removed}
  }
  const days=week(v.start)
  const availability=all("SELECT person,day,capacity FROM availability JOIN people ON people.id=person WHERE family=? AND role!='reader' AND day BETWEEN ? AND ? ORDER BY day,person",f,days[0],days[6])
  const own=days.map(day=>availability.find(x=>x.day===day&&x.person===me.id)?.capacity||0)
  if(act==='setAvailability'){
   check(Array.isArray(v.values)&&v.values.length===7&&v.values.every(n=>Number.isInteger(n)&&n>=0&&n<=5))
   check(JSON.stringify(v.previous)===JSON.stringify(own),409)
   run('DELETE FROM availability WHERE person=? AND day<=?',me.id,days[6])
   v.values.forEach((n,i)=>{if(n)run('INSERT INTO availability VALUES(?,?,?)',me.id,days[i],n)})
   return {}
  }
  const cards=all("SELECT id,kind,title,day,who,done,rev FROM cards WHERE family=? AND kind='task' AND day BETWEEN ? AND ?",f,days[0],days[6])
  const result=propose(cards,availability,days)
  if(act==='rotation')return {own,availability,...result}
  check(act==='assignBatch'&&me.role==='owner',403)
  check(Array.isArray(v.rows)&&v.rows.length>0&&v.rows.length<=50)
  const batch=token(),seen=new Set()
  for(const x of v.rows){
   const match=result.rows.find(r=>r.id===x.id&&r.rev===x.rev&&r.who===x.who)
   check(match&&!seen.has(x.id),409)
   seen.add(x.id)
   check(run("UPDATE cards SET who=?,rev=rev+1 WHERE family=? AND id=? AND rev=? AND who='' AND done=0",x.who,f,x.id,x.rev).changes===1,409)
   run('DELETE FROM rotation_log WHERE card=?',x.id)
   run('INSERT INTO rotation_log VALUES(?,?,?,?)',batch,me.id,x.id,x.rev+1)
  }
  return {batch,count:seen.size}
 })
}
