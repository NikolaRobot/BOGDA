import {DatabaseSync} from 'node:sqlite'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {botAPI,configuration,request} from '../server/bots.mjs'

const db=new DatabaseSync(':memory:')
db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE people(id TEXT PRIMARY KEY,family TEXT);
 INSERT INTO people VALUES('a','one'),('b','one'),('c','two');
 CREATE TABLE cards(family,kind,who,done,title);
 INSERT INTO cards VALUES('one','task','',0,'Private'),('one','task','a',0,'Private'),
 ('one','task','b',0,'Private'),('one','buy','',0,'Private'),
 ('one','buy','a',1,'Private'),('two','task','',0,'Private');`)
db.exec("ALTER TABLE cards ADD COLUMN id; UPDATE cards SET id=rowid; CREATE TABLE proposals(card,recipient,status,untilMs); INSERT INTO proposals VALUES(1,'a','waiting',9999999999999)")
const env={TELEGRAM_BOT_TOKEN:'123:sample',MAX_BOT_TOKEN:'sample2',
 TELEGRAM_WEBHOOK_SECRET:'a'.repeat(40),MAX_WEBHOOK_SECRET:'b'.repeat(40)}
const config=configuration(env),out=[]
assert.throws(()=>configuration({...env,MAX_WEBHOOK_SECRET:env.TELEGRAM_WEBHOOK_SECRET}))
assert.throws(()=>configuration({...env,MAX_BOT_URL:'https://max.ru.attacker.test/example'}))
let down=false
const send=async(url,options)=>{
 if(down)throw Error('offline')
 const body=JSON.parse(options.body)
 out.push({url,body,headers:options.headers})
 return {ok:true,json:async()=>({ok:true,success:true,message:{}})}
}
const get=(q,...args)=>db.prepare(q).get(...args),run=(q,...args)=>db.prepare(q).run(...args)
const check=(ok,status=400)=>{if(!ok)throw {status}}
const hash=s=>createHash('sha256').update(s).digest('hex')
const bots=botAPI({db,get,run,check,hash,tx:f=>f(),limit:()=>{},send,config})
const me={id:'a',family:'one'}
for(const channel of ['telegram','max']){
 const tg=channel==='telegram'
 const api=(a,actor='a')=>bots.api(a,me,{actor,channel})
 const header=tg?'x-telegram-bot-api-secret-token':'x-max-bot-api-secret'
 assert.throws(()=>bots.authorize(channel,{[header]:'wrong'}),{status:403})
 bots.authorize(channel,{[header]:config[channel].secret})
 assert.throws(()=>api('pair','b'),{status:409})
 assert(!JSON.stringify(api('channels')).includes('sample'))
 await request(channel,config,'register',{url:'https://family.test/hooks/'+channel},send)
 assert.equal(out.at(-1).body[tg?'secret_token':'secret'],config[channel].secret)
 let seq=0
 const event=(text,id=72,group=false)=>tg?
 {update_id:++seq,message:{chat:{type:group?'group':'private',id},from:{id},text}}:
 {update_type:'message_created',message:{recipient:{chat_type:group?'chat':'dialog'},sender:{user_id:id},body:{mid:String(++seq),text}}}
 const hook=e=>bots.hook(channel,e)
 const old=api('pair').code
 run('UPDATE botcodes SET expires=1')
 await hook(event('/link '+old))
 assert(!api('channels')[channel].linked)
 const cancelled=api('pair').code
 api('unlink')
 await hook(event('/link '+cancelled))
 assert(!api('channels')[channel].linked)
 const code=api('pair').code
 assert.notEqual(get('SELECT code FROM botcodes').code,code)
 await hook(event('/link '+code,72,true))
 assert(!api('channels')[channel].linked)
 const first=event('/link '+code)
 await hook(first)
 const n=out.length
 await hook(first)
 assert.equal(out.length,n)
 assert(api('channels')[channel].linked)
 await hook(event('/link '+code,73))
 assert.match(out.at(-1).body.text,/недействителен/)
 const plan=event('/plan')
 down=true
 await assert.rejects(hook(plan),{status:503})
 down=false
 await hook(plan)
 const answer=out.at(-1)
 assert.equal(answer.body.text,api('channels').preview)
 assert.match(answer.body.text,/дел — 2.+Покупок — 1/)
 assert(!answer.body.text.includes('Private'))
 if(!tg){
  assert.equal(answer.headers.Authorization,env.MAX_BOT_TOKEN)
  assert.equal(answer.url,'https://platform-api2.max.ru/messages?user_id=72')
 }else assert.equal(answer.body.chat_id,72)
 await hook(event('/stop'))
 assert(!api('channels')[channel].linked)
 await hook(event('/link '+api('pair').code))
 api('unlink')
 assert(!api('channels')[channel].linked)
 await hook(event('/link '+api('pair').code))
}
run('DELETE FROM people WHERE id=?','a')
assert.equal(get('SELECT count(*) n FROM botlinks').n,0)
console.log('PASS: both providers with mocked transport, privacy, expiry, retries, deduplication, revocation')
