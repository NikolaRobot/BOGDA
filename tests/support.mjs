import {strict as assert} from 'node:assert'
import {DatabaseSync} from 'node:sqlite'
import {randomUUID as token} from 'node:crypto'
import {supportAPI} from '../server/support.mjs'
const db=new DatabaseSync(':memory:')
db.exec('PRAGMA foreign_keys=ON; CREATE TABLE people(id TEXT PRIMARY KEY); CREATE TABLE suspended(person TEXT PRIMARY KEY)')
const run=(s,...args)=>db.prepare(s).run(...args)
const get=(s,...args)=>db.prepare(s).get(...args)
const all=(s,...args)=>db.prepare(s).all(...args)
const tx=f=>{db.exec('BEGIN');try{const result=f();db.exec('COMMIT');return result}catch(e){db.exec('ROLLBACK');throw e}}
const check=(x,status=400)=>{if(!x)throw {status}}
const clean=(x,n)=>{check(typeof x==='string'&&x.trim()&&x.length<=n);return x.trim()}
const person=role=>{
 const id=token()
 run('INSERT INTO people VALUES(?)',id)
 return {id,role,family:'same-family'}
}
const reader=person('reader'),owner=person('owner'),staff=person('support'),other=person('support'),admin=person('admin')
let payload={answer:'Черновик'}
const requests=[]
async function send(url,opts){
 requests.push({url,opts})
 return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify(payload)}}]})
}
const config={db,get,all,run,tx,token,check,clean,send,key:'mock-only',limit:()=>{}}
const support=supportAPI(config)
const api=(me,action,v={})=>support('support'+action,me,{actor:me.id,...v})
const denied=(action,status)=>assert.rejects(action,{status})
const body='Секретное обращение',topic='Доступ'
await denied(api(reader,'Open',{topic,body,actor:owner.id}),409)
await denied(api(staff,'Open',{topic,body}),403)
const {id}=await api(reader,'Open',{topic,body})
assert.equal((await api(owner,'List')).tickets.length,0)
await denied(api(owner,'Thread',{id}),404)
await denied(api(owner,'Reply',{id,body,rev:1}),404)
await denied(api(other,'Thread',{id}),403)
assert(!JSON.stringify(await api(staff,'List')).includes(body))
await api(staff,'Claim',{id,rev:1})
await denied(api(other,'Claim',{id,rev:1}),409)
await denied(api(other,'Claim',{id,rev:2}),403)
await denied(api(other,'Reply',{id,rev:2,body}),403)
const input={id,kind:'reply',consent:true,text:'Вопрос о входе'}
await denied(api(other,'Draft',input),403)
await denied(api(staff,'Draft',{...input,consent:false}),403)
await denied(api(reader,'Draft',{text:'План',kind:'task',today:'2026-01-05',consent:true}),403)
assert.equal(requests.length,0)
assert.deepEqual(await api(staff,'Draft',input),payload)
const {url,opts}=requests[0]
assert.equal(url,'https://api.deepseek.com/chat/completions')
assert.equal(opts.headers.Authorization,'Bearer mock-only')
assert(!opts.body.includes(body)&&!opts.body.includes(id)&&!opts.body.includes(staff.id))
assert.equal(JSON.parse(opts.body).messages[1].content,input.text)
assert.equal((await api(reader,'Thread',{id})).posts.length,1)
await api(staff,'Reply',{id,body:'Ответ',rev:2})
await api(reader,'Reply',{id,body:'Спасибо',rev:3})
await api(admin,'Claim',{id,rev:4})
await denied(api(staff,'Thread',{id}),403)
assert.equal((await api(admin,'Thread',{id})).posts.length,3)
await api(admin,'Close',{id,rev:5})
await denied(api(reader,'Reply',{id,rev:6,body}),409)
assert.equal((await api(reader,'List',{status:'closed'})).tickets.length,1)
const task={kind:'task',today:'2026-12-22',text:'Купить хлеб завтра',consent:true}
payload={rows:[{title:'Купить хлеб',day:'2026-12-23'}]}
assert.deepEqual(await api(owner,'Draft',task),payload)
const sent=requests.length
await denied(api(owner,'Draft',{...task,text:'Отправить на user@example.org'}),422)
assert.equal(requests.length,sent)
payload.rows[0].day='2026-02-30'
await denied(api(owner,'Draft',task),503)
await denied(supportAPI({...config,key:''})('supportDraft',owner,{...task,actor:owner.id}),403)
await denied(api(admin,'Delete',{id,rev:6}),403)
await api(reader,'Delete',{id,rev:6})
assert.equal(get('SELECT count(*) n FROM ticket_posts').n,0)
const fresh=await api(reader,'Open',{topic,body})
await api(staff,'Claim',{...fresh,rev:1})
run('INSERT INTO suspended VALUES(?)',staff.id)
await denied(api(staff,'Thread',fresh),403)
await api(other,'Claim',{...fresh,rev:3})
run('DELETE FROM people WHERE id=?',reader.id)
assert.equal(get('SELECT count(*) n FROM ticket_posts').n,0)
console.log('PASS: isolated tickets, assignment, takeover, revision checks, cascade, DeepSeek consent and stub validation')
