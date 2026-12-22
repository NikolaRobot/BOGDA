import {randomBytes,randomUUID,scrypt,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'

const derive=promisify(scrypt)
const salt=()=>randomBytes(16)
const missing=salt()
const staff=role=>['admin','support'].includes(role)
const now=()=>Date.now()
let running=0

export function passwords({db,get,run,tx,hash,token,account,limit,clean,check}){
 db.exec(`
 CREATE TABLE IF NOT EXISTS passwords(
  person TEXT PRIMARY KEY REFERENCES people(id) ON DELETE CASCADE,
  login TEXT UNIQUE NOT NULL, salt BLOB NOT NULL, verifier BLOB NOT NULL);
 CREATE TABLE IF NOT EXISTS session_auth(
  sid TEXT PRIMARY KEY REFERENCES sessions(hash) ON DELETE CASCADE,
  method TEXT NOT NULL, created INTEGER NOT NULL);
 `)
 function loginName(raw){
  const value=clean(raw,160).normalize('NFKC').toLowerCase()
  check(/^[\p{L}\p{N}._-]{3,48}$/u.test(value)||/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))
  return value
 }
 async function digest(secret,s){
  check(typeof secret==='string'&&secret.length>0&&secret.length<=256)
  check(running<2,429)
  running++
  try{return await derive(secret,s,64,{N:131072,r:8,p:1,maxmem:192*1024*1024})}
  finally{running--}
 }
 async function encode(secret){
  check(typeof secret==='string'&&[...secret].length>=15&&secret.trim().length>0)
  const s=salt()
  return [s,await digest(secret,s)]
 }
 function session(id,sid,set,method,remember=false){
  const person=get('SELECT role FROM active WHERE id=?',id)
  check(person,403)
  const persist=remember===true&&!staff(person.role)
  const ttl=['telegram','max'].includes(method)?3600:persist?30*86400:43200
  const raw=token(),key=hash(raw)
  run('DELETE FROM sessions WHERE hash=?',sid)
  run('INSERT INTO sessions VALUES(?,?,?)',key,id,now()+ttl*1000)
  run('INSERT INTO session_auth VALUES(?,?,?)',key,method,now())
  set(raw,persist?ttl:null)
  return {}
 }
 function info(me,sid){
  const row=get('SELECT method,created FROM session_auth WHERE sid=?',sid)
  return {login:get('SELECT login FROM passwords WHERE person=?',me.id)?.login||'',
   method:row?.method||'legacy',recentKey:row?.method==='passkey'&&row.created>now()-300000}
 }
 function revoke(id){
  run('DELETE FROM passwords WHERE person=?',id)
  account.reset(id)
 }
 function portal(role,v){
  check(staff(role)===(v.portal==='staff'),403)
 }
 async function auth(act,v,sid,set){
  const name=loginName(v.login)
  limit('login:'+hash(name),10)
  if(act==='passwordLogin'){
   const row=get('SELECT person,salt,verifier FROM passwords WHERE login=?',name)
   const key=await digest(v.password,row?.salt||missing)
   check(row&&timingSafeEqual(row.verifier,key),403)
   return tx(()=>{
    const user=get('SELECT a.id,a.role FROM active a JOIN passwords p ON p.person=a.id WHERE p.login=? AND p.verifier=?',name,key)
    check(user,403);portal(user.role,v)
    return session(user.id,sid,set,'password',v.remember)
   })
  }
  const code=hash(clean(v.code,64))
  function validate(){
   if(act==='passwordRegister'){
    const invite=get('SELECT family,role FROM codes WHERE hash=? AND expires>?',code,now())
    check(invite,403);portal(invite.role,v)
    const display=clean(v.name,32)
    account.unique(invite.family,display)
    return {...invite,display}
   }
   const target=account.lookup(code)
   portal(get('SELECT role FROM active WHERE id=?',target.id).role,v)
   return target
  }
  validate()
  const [s,key]=await encode(v.password)
  return tx(()=>{
   const data=validate(),id=data.id||randomUUID()
   check(!get('SELECT 1 FROM passwords WHERE login=? AND person<>?',name,id),409)
   if(act==='passwordRegister'){
    run('INSERT INTO people VALUES(?,?,?,?,NULL,NULL,0)',id,data.family,data.display,data.role)
    run('DELETE FROM codes WHERE hash=?',code)
   }else{
    revoke(id)
    run('UPDATE people SET cred=NULL,pub=NULL,counter=0 WHERE id=?',id)
   }
   run('INSERT INTO passwords VALUES(?,?,?,?)',id,name,s,key)
   // Always sign in separately after recovery.
   return act==='passwordReset'?{}:session(id,sid,set,'password')
  })
 }
 async function change(me,v,sid,set){
  check(v.actor===me.id,409)
  limit('change:'+me.id,5)
  const before=get('SELECT * FROM passwords WHERE person=?',me.id)
  const name=before?.login||loginName(v.login)
  if(before){
   const key=await digest(v.current,before.salt)
   check(timingSafeEqual(key,before.verifier),403)
  }else check(info(me,sid).recentKey,403)
  const [s,key]=await encode(v.password)
  return tx(()=>{
   check(get('SELECT 1 FROM sessions WHERE hash=? AND person=? AND expires>?',sid,me.id,now()),401)
   if(before)check(run('UPDATE passwords SET salt=?,verifier=? WHERE person=? AND verifier=?',s,key,me.id,before.verifier).changes,409)
   else{
    check(info(me,sid).recentKey,403)
    check(!get('SELECT 1 FROM passwords WHERE login=? OR person=?',name,me.id),409)
    run('INSERT INTO passwords VALUES(?,?,?,?)',me.id,name,s,key)
   }
   run('DELETE FROM sessions WHERE person=?',me.id)
   run('DELETE FROM recovery WHERE person=?',me.id)
   run('DELETE FROM chat_access WHERE person=?',me.id)
   return session(me.id,sid,set,'password')
  })
 }
 return {auth,session,info,change,revoke}
}
