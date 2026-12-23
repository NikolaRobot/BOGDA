// Family planning, local-first. No account is needed.
if(document.querySelector('link[rel="manifest"]')&&'serviceWorker' in navigator)
 navigator.serviceWorker.register('./sw.js').catch(()=>toast('Офлайн-запуск не настроен. Проверьте соединение.'))
const taskKinds=['task','event']
function focusOrder(a,b){
 return Number(!!b.priority)-Number(!!a.priority)||a.day.localeCompare(b.day)||(a.time||'24').localeCompare(b.time||'24')
}
function me(){
 const t=today(),now=new Date()
 for(let offset=0;offset<8;offset++){
 const d=plus(t,offset)
 const taken=db.items.filter(i=>!i.done&&i.day===d&&i.time&&(!i.owner||i.owner===(person||db.people[0]))).map(spanOf)
 for(let m=540;m<=1260;m+=30){
 if((!offset&&m<=now.getHours()*60+now.getMinutes())||taken.some(([a,b])=>m<b&&a<m+30))continue
 return edit('event',{title:'Время для себя',owner:person||db.people[0],day:d,time:pad(Math.floor(m/60))+':'+pad(m%60),minutes:30,area:'self',note:'Проверьте расписание. Для встреч без длительности учтено 30 минут, записи без времени не учтены.'})
 }}
 fail('Не нашлось свободного интервала. Выберите дату в календаре.')
}
function batchBuy(){
 dialog('Список покупок','<label>По одному продукту в строке<textarea name="items" maxlength="3000" rows="6" required placeholder="Молоко&#10;Хлеб&#10;Бананы"></textarea></label><small>Повторы в открытом списке будут пропущены.</small>','Добавить',v=>{
 const seen=new Set(db.items.filter(i=>i.kind==='buy'&&!i.done&&(i.owner||'')===person).map(i=>i.title.trim().toLowerCase()))
 const added=[]
 for(const title of v.items.split(/[\n;,]/).map(x=>x.trim()).filter(Boolean)){
 if(title.length>300)fail('Название длиннее 300 символов')
 const k=title.toLowerCase()
 if(!seen.has(k)){seen.add(k);added.push({id:uuid(),kind:'buy',title,owner:person})}
 }
 if(!added.length)fail('Нет новых продуктов')
 return change([...db.items,...added],'Добавлено — '+added.length)
 })
}
function reschedule(x){
 const t=plus(today(),1)
 if(x.done||!taskKinds.includes(x.kind))return
 return change(db.items.map(i=>i.id===x.id?{...i,day:t,edited:true}:i),'Перенесено на завтра')
}
let activeAt=Date.now()
function checkIdle(){
 if(db&&Date.now()-activeAt>=10*60000){
 document.body.hidden=true
 window.speechSynthesis?.cancel()
 location.reload()
 return true
 }}
for(const e of ['pointerdown','keydown','touchstart','wheel'])addEventListener(e,()=>{if(!checkIdle())activeAt=Date.now()},{capture:true,passive:true})
setInterval(checkIdle,15000)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkIdle()})
addEventListener('pageshow',e=>{if(e.persisted&&db)location.reload()})
function dateOK(s){return typeof s==='string'&&/^[1-9]\d{3}-\d\d-\d\d$/.test(s)&&iso(date(s))===s}
function valid(d){
 if(d?.pilot!==undefined&&!validPilot(d.pilot))return false
 if(!d||!Array.isArray(d.items)||!Array.isArray(d.people)||!d.people.length||!d.people.every(p=>typeof p==='string'&&p.trim()&&p.length<=40))return false
 if(!validProfiles(d))return false
 if(d.skin!==undefined&&!['','shtab','project','orchestra'].includes(d.skin))return false
 if(d.limit!==undefined&&!['1','3','5'].includes(d.limit))return false
 if(d.capacity!==undefined&&!['0','30','60','120','240','480'].includes(d.capacity))return false
 if(!d.items.every(x=>x&&(x.buyAfter===undefined||typeof x.buyAfter==='string'&&x.buyAfter.length<=300)&&(!x.cluster||clusterNames.includes(x.cluster))&&(!x.stage||Object.hasOwn(stages,x.stage))&&
 ['energy','effort'].every(k=>!x[k]||['low','mid','high'].includes(x[k]))))return false
 if(new Set(d.items.map(i=>i.id)).size!==d.items.length)return false
 if(!d.items.every(x=>x&&(!x.anchor||dateOK(x.anchor))&&['task','event','buy','stock','kid'].includes(x.kind)&&typeof x.id==='string'&&/^[a-f0-9-]{36}$/.test(x.id)&&typeof x.title==='string'&&x.title.trim()&&x.title.length<=300&&
 (!taskKinds.includes(x.kind)&&!x.day||dateOK(x.day))&&(!x.time||/^([01]\d|2[0-3]):[0-5]\d$/.test(x.time))&&(!x.repeat||['0','1','7','month','year','work'].includes(x.repeat))&&
 ['time','note','qty','category','child','birthdayFor','completed','owner','previous','project','after','area'].every(k=>x[k]===undefined||typeof x[k]==='string')&&
 (x.minutes===undefined||Number.isInteger(x.minutes)&&x.minutes>=0&&x.minutes<=480)))return false
 const pp=d.projects||[]
 if(!Array.isArray(pp)||!pp.every(p=>p&&typeof p.id==='string'&&/^[a-f0-9-]{36}$/.test(p.id)&&typeof p.title==='string'&&!!p.title.trim()&&p.title.length<=100&&(!p.day||dateOK(p.day))&&typeof p.note==='string')||new Set(pp.map(p=>p.id)).size!==pp.length)return false
 if(!d.items.every(i=>!i.project||pp.some(p=>p.id===i.project))||!canChain(d.items))return false
 if(d.home&&(!httpsOrigin(d.home.url)||!Array.isArray(d.home.entities)||d.home.entities.length>10||!d.home.entities.every(entityOK)))return false
 return d.reflection===undefined||typeof d.reflection==='string'&&d.reflection.length<=1000
}
function passwordDialog(){
 dialog('Сменить пароль',field('old','Текущий пароль','','password',true)+field('new','Новый пароль от 10 символов','','password',true)+field('check','Повторите пароль','','password',true)+'<small>Изменится только местный ежедневник. Старые копии сохранят прежний пароль. Облачную версию обновите вручную в том же сеансе.</small>','Сменить',async v=>{
 if(v.new!==v.check||v.new.length<10)fail('Проверьте новый пароль и повтор')
 await unlock(saved,v.old)
 const s=b64(random(16))
 await commit(db,await derive(v.new,s),s)
 if(session?.ref){let r=session.rev;remember(null);session.ref=await revisionSlot(session);if(r)remember(r)}
 toast('Пароль изменён. Сохраните свежую копию.')
 })
}
const desktop=location.origin==='https://family.example'&&Boolean(window.chrome?.webview)
function sendSchedule(){
 if(!desktop||trial)return
 const times=localStorage.getItem('familyNotify')==='1'?
 db.items.filter(x=>x.day&&x.time&&!x.done&&!blocked(x)).map(x=>new Date(x.day+'T'+x.time).getTime()).filter(at=>at>Date.now()):null
 window.chrome.webview.postMessage(times)
}
function desktopSettings(){
 if(!desktop||trial)return ''
 const on=localStorage.getItem('familyNotify')==='1'
 return '<section><h3>Уведомления Windows</h3><p class="sub">Пока программа запущена, напоминания всей семьи могут появляться даже при блокировке ежедневника. Названия дел скрыты. Закрытие окна останавливает уведомления.</p>'+btn('notify',on?'Отключить уведомления':'Включить уведомления','pill')+'</section>'
}
