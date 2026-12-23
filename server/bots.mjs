import {randomBytes, timingSafeEqual} from 'node:crypto'
export const providers=['telegram','max']
const maxBase='https://platform-api2.max.ru'
export function configuration(env=process.env){
 const out={}
 for(const name of providers){
  const prefix=name.toUpperCase()
  const token=env[prefix+'_BOT_TOKEN']||'', secret=env[prefix+'_WEBHOOK_SECRET']||''
  const url=env[prefix+'_BOT_URL']||''
  const pattern=name==='telegram'?/^https:\/\/t\.me\/[\w-]+$/:/^https:\/\/max\.ru\/[\w-]+$/
  if(url&&!pattern.test(url))throw Error('Invalid '+prefix+'_BOT_URL')
  if((token||secret)&&(!/^[^\s/?#]+$/.test(token)||!(name==='max'?/^[a-zA-Z0-9-]{32,128}$/:/^[a-zA-Z0-9_-]{32,128}$/).test(secret)))
   throw Error('Check token and webhook secret for '+name)
  out[name]={token,secret,url,enabled:!!token}
 }
 if(out.max.secret&&out.max.secret===out.telegram.secret)throw Error('Use distinct webhook secrets')
 return out
}
export async function request(name,config,action,data,send=fetch){
 const {token,enabled,secret}=config[name]
 if(!enabled)throw Error('Channel disabled')
 const tg=name==='telegram', register=action==='register'
 const endpoint=tg?'https://api.telegram.org/bot'+encodeURI(token)+(register?'/setWebhook':'/sendMessage'):
  maxBase+(register?'/subscriptions':'/messages?user_id='+encodeURIComponent(data.id))
 const body=register?(tg?{url:data.url,secret_token:secret,allowed_updates:['message']}:
  {url:data.url,secret,update_types:['message_created']}):
  (tg?{chat_id:data.id,text:data.text,link_preview_options:{is_disabled:true}}:{text:data.text})
 const res=await send(endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(4500),
  headers:{'Content-Type':'application/json',...tg?{}:{Authorization:token}},body:JSON.stringify(body)})
 if(!res.ok)throw Error('Provider rejected request')
 const result=await res.json()
 if(tg?result.ok!==true:register?result.success!==true:!result.message)throw Error('Provider response invalid')
}
function parse(channel,event){
 const m=event?.message,tg=channel==='telegram'
 if(tg){
  if(m?.chat?.type!=='private'||m.from?.is_bot||m.from?.id!==m.chat.id||!Number.isSafeInteger(event.update_id))return
 }else if(event?.update_type!=='message_created'||m?.recipient?.chat_type!=='dialog'||m.sender?.is_bot||!m.body?.mid)return
 const id=tg?m.from.id:m.sender?.user_id, text=tg?m.text:m.body.text
 if(!Number.isSafeInteger(id)||id<=0||typeof text!=='string'||text.length>128)return
 return {id,key:tg?event.update_id:m.body.mid,text:text.trim()}
}
export function botAPI({db,get,run,check,hash,tx,limit,config=configuration(),send=fetch}){
 db.exec(`
 CREATE TABLE IF NOT EXISTS botlinks(
  channel TEXT, peer TEXT, person TEXT REFERENCES people(id) ON DELETE CASCADE,
  PRIMARY KEY(channel,peer), UNIQUE(channel,person));
 CREATE TABLE IF NOT EXISTS botcodes(
  channel TEXT, code TEXT UNIQUE, person TEXT REFERENCES people(id) ON DELETE CASCADE,
  expires INTEGER, PRIMARY KEY(channel,person));
 CREATE TABLE IF NOT EXISTS chat_access(
  channel TEXT,person TEXT,code TEXT UNIQUE,expires INTEGER,PRIMARY KEY(channel,person),
  FOREIGN KEY(channel,person) REFERENCES botlinks(channel,person) ON DELETE CASCADE);
 CREATE TABLE IF NOT EXISTS botreceipts(key TEXT PRIMARY KEY, expires INTEGER);
 `)
 function prune(){
  run('DELETE FROM botcodes WHERE expires<=?',Date.now())
  run('DELETE FROM botreceipts WHERE expires<=?',Date.now())
 }
 function revokeChat(channel,person){
  run('DELETE FROM chat_access WHERE channel=? AND person=?',channel,person)
  if(get("SELECT 1 FROM sqlite_master WHERE name='session_auth'"))run('DELETE FROM sessions WHERE person=? AND hash IN (SELECT sid FROM session_auth WHERE method=?)',person,channel)
 }
 function consume(code){
  const row=get('SELECT channel,person FROM chat_access WHERE code=? AND expires>?',hash(code),Date.now())
  check(row&&config[row.channel].enabled,403)
  run('UPDATE chat_access SET code=NULL,expires=NULL WHERE channel=? AND person=?',row.channel,row.person)
  return row
 }
 function summary(me){
  const n=kind=>get("SELECT count(*) AS n FROM cards WHERE family=? AND done=0 AND kind=? AND (who='' OR who IS NULL OR who=?)",me.family,kind,me.id).n
  const pending=get("SELECT count(*) AS n FROM proposals JOIN cards ON cards.id=card WHERE family=? AND recipient=? AND status='waiting' AND untilMs>? AND done=0",me.family,me.id,Date.now()).n
  return 'BOGDA · Ваши и общие позиции за все даты. Открытых дел — '+n('task')+'. Покупок — '+n('buy')+'.'+(pending?' Ждут вашего ответа — '+pending+'. Откройте доску.':'')
 }
 function api(act,me,v){
  check(v.actor===me.id,409)
  const linked=channel=>!!get('SELECT 1 FROM botlinks WHERE channel=? AND person=?',channel,me.id)
  if(act==='channels')return {preview:summary(me),...Object.fromEntries(providers.map(c=>[c,{enabled:config[c].enabled,linked:linked(c),login:!!get('SELECT 1 FROM chat_access WHERE channel=? AND person=?',c,me.id),url:config[c].url}]))}
  const c=v.channel
  check(providers.includes(c))
  if(act==='chatAccess')return tx(()=>{
   check(typeof v.enabled==='boolean'&&linked(c),409)
   if(v.enabled){
    check(config[c].enabled,503)
    run('INSERT OR IGNORE INTO chat_access(channel,person) VALUES(?,?)',c,me.id)
   }else revokeChat(c,me.id)
   return {}
  })
  if(act==='unlink')return tx(()=>{
   revokeChat(c,me.id)
   for(const t of ['botlinks','botcodes'])run('DELETE FROM '+t+' WHERE channel=? AND person=?',c,me.id)
   return {}
  })
  check(act==='pair'&&config[c].enabled,503)
  check(!linked(c),409)
  limit('pair:'+me.id,8)
  const code=randomBytes(12).toString('hex'),expires=Date.now()+300000
  run('INSERT OR REPLACE INTO botcodes VALUES(?,?,?,?)',c,hash(code),me.id,expires)
  return {code,expires}
 }
 function authorize(c,headers){
  check(providers.includes(c)&&config[c].enabled,404)
  const key=c==='telegram'?'x-telegram-bot-api-secret-token':'x-max-bot-api-secret'
  const value=Buffer.from(headers[key]||''),expected=Buffer.from(config[c].secret)
  check(value.length===expected.length&&timingSafeEqual(value,expected),403)
 }
 async function hook(c,event){
  const msg=parse(c,event)
  if(!msg)return
  const peer=hash(c+':'+msg.id),key=hash(c+':'+msg.key)
  if(get('SELECT 1 FROM botreceipts WHERE key=?',key))return
  limit('bot:'+peer,12)
  const reply=tx(()=>{
   const me=get('SELECT p.id,p.family FROM botlinks b JOIN people p ON p.id=b.person WHERE b.channel=? AND b.peer=?',c,peer)
   const match=msg.text.match(/^\/link ([a-f0-9]{24})$/)
   let answer='Войдите на семейную доску и отправьте /link с кодом. Команда /plan покажет сводку, /stop отключит связь.'
   if(msg.text==='/stop'){
    if(me)revokeChat(c,me.id)
    run('DELETE FROM botlinks WHERE channel=? AND peer=?',c,peer)
    answer='Связь отключена.'
   }else if(me&&msg.text==='/login'){
    const code=randomBytes(16).toString('base64url')
    const result=run('UPDATE chat_access SET code=?,expires=? WHERE channel=? AND person=?',hash(code),Date.now()+120000,c,me.id)
    answer=result.changes?'Код для входа в BOGDA на 2 минуты. Никому его не сообщайте.\n'+code:'Сначала разрешите вход через этот чат на вкладке «Связи».'
   }else if(match){
    const link=get('SELECT person FROM botcodes WHERE channel=? AND code=? AND expires>?',c,hash(match[1]),Date.now())
    if(me)answer='Чат уже подключён. Для смены профиля отправьте /stop.'
    else if(link){
     run('DELETE FROM botcodes WHERE channel=? AND person=?',c,link.person)
     run('INSERT INTO botlinks VALUES(?,?,?)',c,peer,link.person)
     answer='Готово. /plan — сводка, /stop — отключить.'
    }else answer='Код недействителен. Создайте новый на семейной доске.'
   }else if(me&&msg.text==='/plan')answer=summary(me)
   run('INSERT INTO botreceipts VALUES(?,?)',key,Date.now()+172800000)
   return answer
  })
  try{await request(c,config,'send',{id:msg.id,text:reply},send)}
  catch{
   // Registration is already committed. A redelivery rechecks current permissions.
   run('DELETE FROM botreceipts WHERE key=?',key)
   check(false,503)
  }
 }
 return {api,authorize,hook,prune,consume}
}
