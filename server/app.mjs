import {coordination} from './coordination.mjs'
import {passwords} from './passwords.mjs'
import {accounts} from './accounts.mjs'
import {supportAPI} from './support.mjs'
import {botAPI} from './bots.mjs'
import {draft,draftsEnabled} from './draft.mjs'
import {rotationAPI} from './rotation.mjs'
import http from 'node:http'
import {DatabaseSync,backup} from 'node:sqlite'
import {readFileSync,mkdirSync} from 'node:fs'
import {randomBytes,randomUUID,createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {generateRegistrationOptions,generateAuthenticationOptions,verifyRegistrationResponse,verifyAuthenticationResponse} from '@simplewebauthn/server'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const origin=process.env.BOGDA_ORIGIN||'http://localhost:8787',url=new URL(origin),rpID=url.hostname
if(origin!==url.origin||!(origin==='http://localhost:8787'||url.protocol==='https:'&&/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(rpID)))throw Error('Use https://your.domain without trailing slash')
const dir=process.env.BOGDA_DATA||'data'
mkdirSync(dir,{recursive:true,mode:0o700})
const db=new DatabaseSync(dir+'/family.sqlite')
async function snapshot(label){
 const target=dir+'/'+label+'-'+Date.now()+'-'+randomUUID()+'.sqlite'
 await backup(db,target)
 const copy=new DatabaseSync(target,{readOnly:true})
 try{
  if(copy.prepare('PRAGMA quick_check').get().quick_check!=='ok')throw Error('SQLite snapshot did not pass quick_check')
 }finally{copy.close()}
 return target
}
// Save the pre-upgrade database before the first schema write on an older installation.
const hasTable=name=>db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name)
if(hasTable('cards')&&!hasTable('availability')&&(!process.argv[2]||process.argv[2]==='local')){
 console.error('Verified pre-upgrade copy:',await snapshot('before-v28'))
}
if(hasTable('availability')&&!hasTable('recovery'))console.error('Verified pre-upgrade copy:',await snapshot('before-v31'))
if(hasTable('recovery')&&!hasTable('passwords')&&!process.argv[2]?.match(/^(backup|list)$/))console.error('Verified pre-upgrade copy:',await snapshot('before-v32'))
if(hasTable('passwords')&&!hasTable('proposals')&&(!process.argv[2]||process.argv[2]==='local'))console.error('Verified pre-upgrade copy:',await snapshot('before-v33'))
db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000; PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS people(id TEXT PRIMARY KEY,family TEXT,name TEXT,role TEXT,cred TEXT UNIQUE,pub BLOB,counter INTEGER,UNIQUE(family,name));
CREATE TABLE IF NOT EXISTS codes(hash TEXT PRIMARY KEY,family TEXT,role TEXT,expires INTEGER);
CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,person TEXT REFERENCES people(id) ON DELETE CASCADE,expires INTEGER);
CREATE TABLE IF NOT EXISTS cards(id TEXT PRIMARY KEY,family TEXT,kind TEXT,title TEXT,day TEXT,who TEXT,ingredients TEXT,done INTEGER,author TEXT,rev INTEGER);
CREATE TABLE IF NOT EXISTS batches(batch TEXT,card TEXT PRIMARY KEY REFERENCES cards(id) ON DELETE CASCADE);
CREATE TABLE IF NOT EXISTS comments(id TEXT PRIMARY KEY,card TEXT REFERENCES cards(id) ON DELETE CASCADE,author TEXT,body TEXT);`)
const run=(q,...args)=>db.prepare(q).run(...args),get=(q,...args)=>db.prepare(q).get(...args),all=(q,...args)=>db.prepare(q).all(...args)
const hash=s=>createHash('sha256').update(s).digest('hex'),token=()=>randomBytes(24).toString('base64url')
function invite(family,role){
 const code=token()
 run('INSERT INTO codes VALUES(?,?,?,?)',hash(code),family,role,Date.now()+900000)
 return code
}
const cmd=process.argv[2]
if(cmd==='local-admin'){
 tx(()=>{
  if(origin!=='http://localhost:8787')throw Error('Local profile only')
  if(get("SELECT 1 FROM people WHERE role='admin'"))console.log('An administrator already exists. Sign in at http://localhost:8787/admin')
  else {
   run("DELETE FROM codes WHERE role='admin'")
   console.log('Admin invitation / 15 min:',invite('staff','admin'))
  }
 })
 process.exit()
}
if(cmd==='admin'){console.log('Admin / 15 min:',invite('staff','admin'));process.exit()}
if(cmd==='create'){console.log('New family / owner code (15 min):',invite(randomUUID(),'owner'));process.exit()}
if(cmd==='backup'){console.log(await snapshot('backup'));process.exit()}
if(cmd==='list'){console.table(all('SELECT id,family,name,role FROM people'));process.exit()}
const check=(x,status=400)=>{if(!x)throw {status}}
const clean=(x,n,min=1)=>{check(typeof x==='string'&&x.trim().length>=min&&x.length<=n);return x.trim()}
const account=accounts({db,run,get,all,check,clean,tx,token,hash,limit,invite})
if(cmd==='recover'){
 const a=get('SELECT id FROM active WHERE id=?',process.argv[3]||'')
 if(!a)throw Error('Active profile UUID required')
 const result=tx(()=>{account.reset(a.id);return account.issue(a.id,900000)})
 console.log('Recovery / 15 min:',result.code);process.exit()
}
const credentials=passwords({db,get,run,tx,hash,token,account,limit,clean,check})
const challenges=new Map(),rates=new Map(),now=()=>Date.now()
const cookie=url.protocol==='https:'?'__Host-bogda':'bogda_dev'
function prune(){
 bots.prune();run('DELETE FROM recovery WHERE expires<=?',now())
 for(const m of [challenges,rates])for(const [id,x] of m)if(x.until<=now())m.delete(id)
 run('DELETE FROM sessions WHERE expires<=?',now());run('DELETE FROM codes WHERE expires<=?',now())
}
const bots=botAPI({db,get,run,check,hash,tx,limit})
prune();setInterval(prune,60000).unref()
function limit(id,n){
 let r=rates.get(id)
 if(!r||r.until<=now()){r={until:now()+60000,n:0};rates.set(id,r)}
 check(++r.n<=n,429)
}
function tx(fn){
 db.exec('BEGIN IMMEDIATE')
 try{const r=fn();db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}
}
const support=supportAPI({db,run,get,all,tx,check,limit,clean,token})
const coord=coordination({db,run,get,all,check,now})
const rotation=rotationAPI({coord,db,run,get,all,tx,check,token})
async function api(req,res,act,v){
 const sid=hash(('; '+(req.headers.cookie||'')).split('; '+cookie+'=')[1]?.split(';')[0]||'')
 function set(s,ttl){res.setHeader('Set-Cookie',cookie+'='+s+'; Path=/; HttpOnly; SameSite=Strict'+(ttl===null?'':'; Max-Age='+ttl)+(cookie==='bogda_dev'?'':'; Secure'))}
 if(['passwordLogin','passwordRegister','passwordReset'].includes(act))return credentials.auth(act,v,sid,set)
 if(act==='chatLogin')return tx(()=>{
  const {person,channel}=bots.consume(clean(v.code,64))
  return credentials.session(person,sid,set,channel)
 })
 if(act==='start'){
 const id=token(),recover=v.recover===true,reg=recover||v.register===true
 const code=reg?hash(clean(v.code,64)):''
 const target=recover?account.lookup(code):null
 const user=target?.id||randomUUID(),name=target?.name||(reg?clean(v.name,32):'')
 if(reg&&!recover){
  const inv=get('SELECT family FROM codes WHERE hash=? AND expires>?',code,now())
  check(inv,403);account.unique(inv.family,name)
 }
 const options=reg?await generateRegistrationOptions({rpID,rpName:'BOGDA',userID:Buffer.from(user),userName:name+' · '+user.slice(0,6),userDisplayName:name,authenticatorSelection:{residentKey:'required',userVerification:'required'},supportedAlgorithmIDs:[-7,-257]}):await generateAuthenticationOptions({rpID,userVerification:'required'})
 challenges.set(id,{reg,recover,staffOnly:v.portal==='staff',remember:v.remember===true,user,name,code,challenge:options.challenge,until:now()+120000})
 return {id,options}
 }
 if(act==='finish'){
 const c=challenges.get(v.id);challenges.delete(v.id);check(c&&c.until>now(),403)
 const o={response:v.answer,expectedOrigin:origin,expectedRPID:rpID,expectedChallenge:c.challenge,requireUserVerification:true}
 let user=c.user
 if(c.reg){
 const r=await verifyRegistrationResponse(o);check(r.verified,403)
 const k=r.registrationInfo.credential
 tx(()=>{
 if(c.recover){
  check(account.lookup(c.code).id===user,403)
  check(!get('SELECT 1 FROM people WHERE cred=?',k.id),409)
  if(c.staffOnly)check(get('SELECT 1 FROM active WHERE id=? AND family=?',user,'staff'),403)
 credentials.revoke(user)
  run('UPDATE people SET cred=?,pub=?,counter=? WHERE id=?',k.id,k.publicKey,k.counter,user)
  return
 }
 const inv=get('SELECT * FROM codes WHERE hash=? AND expires>?',c.code,now());check(inv,403)
 if(c.staffOnly)check(inv.family==='staff',403)
 account.unique(inv.family,c.name)
 run('INSERT INTO people VALUES(?,?,?,?,?,?,?)',user,inv.family,c.name,inv.role,k.id,k.publicKey,k.counter)
 run('DELETE FROM codes WHERE hash=?',c.code)
 })
 }else{
 const a=get('SELECT * FROM active WHERE cred=?',v.answer.id);check(a,403)
 if(c.staffOnly)check(a.family==='staff',403)
 const r=await verifyAuthenticationResponse({...o,credential:{id:a.cred,publicKey:a.pub,counter:a.counter}})
 check(r.verified,403);user=a.id
 check(run('UPDATE people SET counter=? WHERE id=? AND counter=? AND cred=? AND id IN (SELECT id FROM active)',r.authenticationInfo.newCounter,user,a.counter,a.cred).changes,403)
 }
 return tx(()=>credentials.session(user,sid,set,'passkey',c.remember))
 }
 const me=get('SELECT p.* FROM active p JOIN sessions s ON s.person=p.id WHERE s.hash=? AND s.expires>?',sid,now())
 check(me,401)
 const f=me.family,owner=me.role==='owner'
 const staff=me.role==='admin'||me.role==='support'
 if(act==='logout'){run('DELETE FROM sessions WHERE hash=?',sid);set('',0);return {}}
 const authInfo=credentials.info(me,sid)
 const chatSession=['telegram','max'].includes(authInfo.method)
 if(chatSession)check(!['changePassword','recoveryCode','revokeRecovery','logoutOthers','pair','unlink','chatAccess','invite','ban','unban','remove','setWords','rename'].includes(act),403)
 if(act==='changePassword')return credentials.change(me,v,sid,set)
 if(['recoveryCode','revokeRecovery','logoutOthers','ban','unban','rename','setWords','inviteStaff'].includes(act))return account.manage(act,me,v,sid)
 if(act.startsWith('support'))return support(act,me,v)
 if(!staff&&get("SELECT 1 FROM proposals WHERE status='waiting' AND untilMs<=? LIMIT 1",now()))tx(()=>coord.expire(f))
 if(['offer','accept','decline','cancelOffer','reschedule'].includes(act)){
  check(!staff,403);return tx(()=>coord.change(me,v,act))
 }
 if(act==='state'){
  const people=me.role==='support'?[{id:me.id,name:me.name,role:me.role}]:all('SELECT id,name,role FROM active WHERE family=?',f)
  return {authInfo:chatSession?{chat:true}:authInfo,...account.info(me),staff,deepseek:!!process.env.DEEPSEEK_API_KEY,drafts:!staff&&draftsEnabled,id:me.id,role:me.role,people,
   cards:staff?[]:coord.cards(f),
   comments:staff?[]:all('SELECT card,comments.author,body FROM comments JOIN cards ON cards.id=card WHERE family=? ORDER BY comments.rowid',f)}
 }
 check(!staff,403)
 if(['pair','unlink','channels','chatAccess'].includes(act))return bots.api(act,me,v)
 if(act==='draft'){
  check(draftsEnabled&&me.role!=='reader',403)
  check(v.actor===me.id,409)
  limit('draft:'+me.id,6)
  return draft(v)
 }
 if(['rotation','setAvailability','assignBatch','unassignBatch'].includes(act))return rotation(act,me,v)
 if(act==='responses')return {id:me.id,cards:coord.cards(f).filter(c=>c.author===me.id).map(({id,rev,day,atTime,done,who,status})=>({id,rev,day,atTime,done,who:!!who,status}))}
 if(act==='roster')return {id:me.id,role:me.role,people:all('SELECT id,name FROM active WHERE family=? AND role<>?',f,'reader')}
 if(act==='batch'||act==='withdraw'){
  check(v.actor===me.id,409)
  check(me.role!=='reader',403)
 }
 if(act==='withdraw'){
  return tx(()=>{
   const rows=all('SELECT cards.id,rev FROM cards JOIN batches ON batches.card=cards.id WHERE batch=? AND family=? AND author=?',clean(v.batch,36),f,me.id)
   check(rows.length,404)
   const untouched=rows.filter(row=>row.rev===1)
   for(const row of untouched)run('DELETE FROM cards WHERE id=?',row.id)
   run('DELETE FROM batches WHERE batch=? AND card IN (SELECT id FROM cards WHERE family=? AND author=?)',v.batch,f,me.id)
   return {removed:untouched.length,kept:rows.length-untouched.length}
  })
 }
 if(act==='invite'){check(owner,403);check(['member','reader'].includes(v.role));return {code:invite(f,v.role)}}
 if(act==='remove'){
 check(owner,403);check(run("DELETE FROM people WHERE id=? AND family=? AND role!='owner'",v.id,f).changes,404)
 run("UPDATE cards SET who='',rev=rev+1 WHERE who=? AND family=?",v.id,f);return {}
 }
 check(me.role!=='reader',403)
 const items=()=>get('SELECT count(*) n FROM cards WHERE family=?',f).n
 function add(kind,title,day='',who='',ingredients='',params={}){
 account.moderate(f,title,ingredients)
 check(items()<1000,413)
 const id=randomUUID()
 run('INSERT INTO cards VALUES(?,?,?,?,?,?,?,?,?,1)',id,f,kind,title,day,who===me.id||kind==='meal'?who:'',ingredients,0,me.id)
 if(kind==='task')coord.effort(id,params)
 if(who&&who!==me.id&&kind!=='meal')coord.invite(id,me,who,v.until)
 return id
 }
 const validDay=day=>/^\d{4}-\d\d-\d\d$/.test(day)&&Number.isFinite(Date.parse(day))&&new Date(day).toISOString().slice(0,10)===day
 if(act==='batch'){
  check(Array.isArray(v.rows)&&v.rows.length>0&&v.rows.length<=50)
  const who=clean(v.who||'',36,0),batch=randomUUID()
  return tx(()=>{
   if(who)check(get("SELECT 1 FROM active WHERE family=? AND id=? AND role!='reader'",f,who),409)
   if(v.menu){
    const {from,to,cards}=v.menu
    check(typeof from==='string'&&typeof to==='string'&&validDay(from)&&validDay(to)&&Array.isArray(cards))
    const meals=all("SELECT id,rev FROM cards WHERE family=? AND kind='meal' AND done=0 AND day BETWEEN ? AND ? ORDER BY rowid DESC",f,from,to)
    check(JSON.stringify(meals.map(c=>[c.id,c.rev]))===JSON.stringify(cards),409)
   }
   const norm=x=>x.trim().toLowerCase().replace(/\s+/g,' ')
   const key=x=>JSON.stringify([x.kind,x.day,norm(x.title)])
   const seen=new Set(all("SELECT kind,day,title FROM cards WHERE family=? AND done=0",f).map(key))
   // Recover only links created by this actor for this exact batch, never by title alone.
   const fingerprint=hash(JSON.stringify(v))
   let count=0;const links=[]
   for(const [rowIndex,row] of v.rows.entries()){
    check(row&&['buy','task'].includes(row.kind))
    const title=clean(row.title,160),day=clean(row.day||'',10,0)
    check(!day||row.kind==='task'&&validDay(day))
    const k=key({kind:row.kind,title,day})
    const request='batch:'+fingerprint+':'+rowIndex
    if(seen.has(k)){
     const prior=get(`SELECT c.id FROM created_cards r JOIN cards c ON c.id=r.card
      JOIN batches b ON b.card=c.id WHERE r.actor=? AND r.request=? AND c.family=? AND c.done=0`,me.id,request,f)
     if(prior)links.push({id:prior.id,rowIndex})
     continue
    }
    const id=add(row.kind,title,day,who,'',row)
    run('INSERT OR REPLACE INTO created_cards(actor,request,fingerprint,card) VALUES(?,?,?,?)',me.id,request,fingerprint,id)
    links.push({id,rowIndex})
    run('INSERT INTO batches VALUES(?,?)',batch,id)
    seen.add(k);count++
   }
   return {links,count,skipped:v.rows.length-count,batch:count?batch:null}
  })
 }
 if(act==='add'){
 check(['task','buy','meal'].includes(v.kind))
 const day=clean(v.day||'',10,v.kind==='meal'?10:0),who=clean(v.who||'',36,0)
 check(!day||validDay(day))
 if(who)check(get('SELECT 1 FROM active WHERE family=? AND id=? AND role<>?',f,who,'reader'))
 return tx(()=>{
  const {requestId}=v
  if(requestId!==undefined){
   check(v.actor===me.id,409)
   check(typeof requestId==='string'&&/^[a-f0-9-]{36}$/.test(requestId))
   const prior=get('SELECT card,fingerprint FROM created_cards WHERE actor=? AND request=?',me.id,requestId)
   if(prior){check(prior.fingerprint===hash(JSON.stringify(v)),409);return {id:prior.card}}
  }
  const id=add(v.kind,clean(v.title,160),day,who,v.kind==='meal'?clean(v.ingredients||'',600,0):'',v)
  if(requestId)run('INSERT INTO created_cards VALUES(?,?,?,?)',me.id,requestId,hash(JSON.stringify(v)),id)
  return {id}
 })
 }
 const card=get('SELECT * FROM cards WHERE id=? AND family=?',v.id,f);check(card,404)
 check(card.rev===v.rev,409)
 if(['claim','toggle'].includes(act)){
  check(!get("SELECT 1 FROM proposals WHERE card=? AND status='waiting'",card.id),409)
  if(act==='toggle'&&card.kind!=='meal')check(!card.who||card.who===me.id,403)
 }
 if(act==='claim'||act==='release'){
 check(!card.done&&['task','buy'].includes(card.kind),409)
 check(act==='claim'?!card.who:card.who===me.id,409)
 run('DELETE FROM proposals WHERE card=?',card.id)
 run('UPDATE cards SET who=?,rev=rev+1 WHERE id=?',act==='claim'?me.id:'',card.id)
 }else if(act==='toggle')run('UPDATE cards SET done=1-done,rev=rev+1 WHERE id=?',card.id)
 else if(act==='delete'){check(owner||card.author===me.id,403);run('DELETE FROM cards WHERE id=?',card.id)}
 else if(act==='comment'){
 check(get('SELECT count(*) n FROM comments WHERE card=?',card.id).n<30,413)
 account.moderate(f,clean(v.text,280))
 run('INSERT INTO comments VALUES(?,?,?,?)',randomUUID(),card.id,me.id,clean(v.text,280))
 run('UPDATE cards SET rev=rev+1 WHERE id=?',card.id)
 }else if(act==='shop'){
 check(card.kind==='meal')
 const seen=new Set(all("SELECT title FROM cards WHERE family=? AND kind='buy' AND done=0",f).map(i=>i.title.toLowerCase()))
 let count=0
 tx(()=>{for(const t of card.ingredients.split(/[,;\n]/).map(s=>s.trim()).filter(Boolean)){
 if(!seen.has(t.toLowerCase())){add('buy',clean(t,160));seen.add(t.toLowerCase());count++}
 }})
 return {count}
 }else check(false)
 return {}
}
const files={'/admin':'family.html','/login.js':'login.js','/login.css':'login.css','/account.js':'account.js','/support.js':'support.js','/account.css':'account.css','/support.css':'support.css','/':'../web/index.html','/index.html':'../web/index.html','/sw.js':'../web/sw.js','/icon-192.png':'../web/icon-192.png','/icon-512.png':'../web/icon-512.png','/manifest.webmanifest':'../web/manifest.webmanifest','/family':'family.html','/family.css':'family.css','/family.js':'family.js','/channels.js':'channels.js','/weekly.js':'weekly.js','/rotation.js':'rotation.js','/auth.js':'node_modules/@simplewebauthn/browser/dist/bundle/index.umd.min.js'}
const types={js:'text/javascript',css:'text/css',html:'text/html',webmanifest:'application/manifest+json',png:'image/png'}
const assets=new Map(Object.entries(files).map(([key,path])=>[key,{body:readFileSync(path),type:types[path.split('.').pop()]}]))
// Only the bundled family server enables direct transfer from the same origin.
for(const route of ['/','/index.html']){
 const page=assets.get(route)
 page.body=Buffer.from(page.body.toString().replace('<title>','<meta name="bogda-family" content="1"><title>').replace('connect-src https:',"connect-src 'self' https:"))
}
http.createServer({requestTimeout:15000,headersTimeout:10000},async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Referrer-Policy','no-referrer')
 res.setHeader('X-Frame-Options','DENY')
 try{
 if(req.method==='GET'&&req.url==='/healthz'){
  check(get('SELECT 1'),503)
  res.setHeader('Content-Type','application/json');res.end('{"ok":true}');return
 }
 check(req.headers.host===url.host,403)
 if(req.method==='POST'&&['/hooks/telegram','/hooks/max'].includes(req.url)){
  const c=req.url.slice(7)
  bots.authorize(c,req.headers)
  check(req.headers['content-type']?.split(';')[0]==='application/json')
  const parts=[];let length=0
  for await(const chunk of req){length+=chunk.length;check(length<=131072,413);parts.push(chunk)}
  await bots.hook(c,JSON.parse(Buffer.concat(parts).toString()))
  res.setHeader('Content-Type','application/json');res.end('{}');return
 }
 if(req.method==='GET'){
 const file=assets.get(req.url);check(file,404)
 if(['/family','/admin','/family.js','/auth.js'].includes(req.url))res.setHeader('Content-Security-Policy',"default-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'")
 res.setHeader('Content-Type',file.type+'; charset=utf-8');res.end(file.body);return
 }
 check(req.method==='POST'&&req.url.startsWith('/api/')&&req.headers.origin===origin&&req.headers['content-type']==='application/json',403)
 const act=req.url.slice(5),ip=cookie==='bogda_dev'?'local':req.headers['x-forwarded-for']||'proxy'
 limit(ip,300);if(['start','finish','passwordLogin','passwordRegister','passwordReset','chatLogin'].includes(act))limit('auth:'+ip,36)
 const parts=[];let len=0
 for await(const chunk of req){len+=chunk.length;check(len<=65536,413);parts.push(chunk)}
 const result=await api(req,res,act,JSON.parse(Buffer.concat(parts).toString()))
 res.setHeader('Content-Type','application/json');res.end(JSON.stringify(result))
 }catch(e){res.writeHead([400,401,403,404,409,413,422,429,503].includes(e.status)?e.status:400);res.end('{}')}
}).listen(8787,process.env.BOGDA_LISTEN==='0.0.0.0'?'0.0.0.0':'127.0.0.1',()=>{
 console.log('BOGDA 33  '+origin+'/family')
 if(cmd==='local'&&origin==='http://localhost:8787'&&!get("SELECT 1 FROM people WHERE role='owner'")){
  tx(()=>{
   run("DELETE FROM codes WHERE role='owner'")
   console.log('Owner code / 15 min:',invite(randomUUID(),'owner'))
  })
 }
})
