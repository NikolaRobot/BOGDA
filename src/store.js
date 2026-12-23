const $=s=>document.querySelector(s),main=$('main'),modal=$('dialog'),nav=$('nav')
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const pad=n=>String(n).padStart(2,'0'),iso=d=>[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-')
const today=()=>iso(new Date()),date=s=>new Date(s+'T12:00:00'),plus=(s,n)=>{let d=date(s);d.setDate(d.getDate()+n);return iso(d)}
const fmt=(s,opt={day:'numeric',month:'short',year:'numeric'})=>date(s).toLocaleDateString('ru-RU',opt)
const uuid=()=>crypto.randomUUID(),slot='family20',enc=new TextEncoder()
const b64=a=>{let s='';for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode(...a.subarray(i,i+8192));return btoa(s)}
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)),random=n=>crypto.getRandomValues(new Uint8Array(n))
async function derive(password,salt){
 const base=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveKey'])
 return crypto.subtle.deriveKey({name:'PBKDF2',salt:bytes(salt),iterations:600000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
async function seal(data,key,salt){
 const iv=random(12),body=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,enc.encode(JSON.stringify(data)))
 return JSON.stringify({version:20,salt,iv:b64(iv),body:b64(new Uint8Array(body))})
}
async function unlock(raw,password){
 const v=JSON.parse(raw)
 if(v.version!==20||bytes(v.salt).length!==16||bytes(v.iv).length!==12)throw Error()
 const k=await derive(password,v.salt)
 const d=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(v.iv)},k,bytes(v.body))))
 if(!valid(d))fail('Формат данных не поддерживается. Текущие записи сохранены.')
 return [d,k,v.salt]
}
let trial=false,undo=null
let db,key,salt,saved,view=0,day=today(),person='',busy=false,timer,session,query='',pending
function toast(msg,allowUndo=false){let t=$('#toast');t.textContent=msg;t.hidden=false;clearTimeout(timer);if(allowUndo)t.insertAdjacentHTML('beforeend',btn('undo','Отменить','undo'))
 timer=setTimeout(()=>{t.hidden=true;undo=null},allowUndo?10000:4200)}
function error(msg){if(modal.open)$('#err').textContent=msg;else toast(msg)}
async function guard(fn){
 if(busy)return
 busy=true
 try{await fn()}catch(e){error(e.user||'Не удалось сохранить или открыть данные. Проверьте пароль, файл и доступное место.')}finally{busy=false}
}
function fail(user){throw {user}}
async function commit(next,k=key,s=salt){
 if(!valid(next))fail('Проверьте даты и поля записи')
 if(trial){db=next;undo=null;modal.close();render();return}
 const raw=await seal(next,k,s)
 if(raw.length>5900000)fail('Достигнут лимит. Сохраните копию и удалите старые записи.')
 await atomicWrite(()=>localStorage.setItem(slot,raw))
 undo=null;$('#toast').hidden=true;db=next;key=k;salt=s;saved=raw
 if(!db.people.includes(person))person=''
 modal.close();render()
}
async function atomicWrite(fn){
 const write=()=>{
 if(localStorage.getItem(slot)!==saved)fail('Данные изменились в другой вкладке. Обновите страницу.')
 return fn()
 }
 return navigator.locks? navigator.locks.request('family20.write',write):write()
}
async function change(items,msg){
 const before=db
 await commit({...db,items})
 undo={before,current:db,until:Date.now()+10000}
 toast(msg,true)
}
async function undoLast(){
 if(!undo||undo.current!==db||Date.now()>undo.until)fail('Срок отмены истёк')
 await commit(undo.before)
 toast('Изменение отменено')
}
function download(raw,name,type='application/json'){
 if(window.FamilyFiles)return FamilyFiles.postMessage(JSON.stringify({raw,name}))
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([raw],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
function entry(){
 saved=localStorage.getItem(slot)
 nav.style.display='none';$('#tools').innerHTML=''
 main.innerHTML='<div class="hero"><small>BOGDA</small><h1>'+(saved?'С возвращением':'Семья в своём ритме')+'</h1><p>Один план для всей семьи. Пять главных дел на сегодня. И время для себя.</p></div><section><h2>'+(saved?'Открыть ежедневник':'Создать ежедневник')+'</h2><p class="sub">'+(saved?'Введите локальный пароль.':'Придумайте пароль от 8 символов. Он потребуется при каждом открытии и для восстановления копии. Восстановить забытый пароль нельзя.')+'</p><form id="login"><label>Пароль<input id="pass" type="password" autocomplete="'+(saved?'current-password':'new-password')+'" required minlength="8"></label>'+(saved?'':'<label>Повторите пароль<input type="password" autocomplete="new-password" id="again" required></label>')+'<button class="primary">'+(saved?'Открыть':'Начать')+'</button></form></section>'+btn('restore','Открыть копию из файла')+(saved?btn('demo','Песочница · без входа','demoBtn'):btn('demo','Попробовать на примере','demoBtn'))+'<p class="sub">Записи хранятся на этом устройстве. Сохраняйте резервные копии перед переносом или очисткой браузера.</p>'
 if(document.querySelector('link[rel="manifest"]'))main.insertAdjacentHTML('beforeend',btn('install','Установка и работа без сети','pill'))
 main.insertAdjacentHTML('beforeend','<p class="sub">Уже есть семейный логин? Откройте доску. Вход на сервер и восстановление профиля выполняются отдельно от пароля этого устройства.</p>'+btn('family','Вместе · семейная доска','pill'))
 $('#login').onsubmit=e=>{e.preventDefault();guard(async()=>{
 const p=$('#pass').value
 if(saved){[db,key,salt]=await unlock(saved,p);render()}
 else{if(p!==$('#again').value)fail('Пароли не совпадают')
 const s=b64(random(16));await commit({items:[],people:['Я'],theme:matchMedia('(prefers-color-scheme: dark)').matches},await derive(p,s),s)}
 })}
}
$('#file').onchange=async e=>{
 const f=e.target.files[0];e.target.value=''
 if(!f)return
 if(f.size>6000000)return toast('Слишком большой файл')
 restore(await f.text())
}
function restore(raw,revision){
 if(trial)return toast('Выйдите из деморежима, чтобы восстановить копию.')
 if(db&&saved!==localStorage.getItem(slot))return error('Данные изменились в другой вкладке. Обновите страницу.')
 const before=saved
 dialog('Открыть копию','<p>Текущий ежедневник будет заменён после проверки пароля. Сначала сохраните его копию.</p>'+(db?btn('export','Сохранить местную копию','pill'):'')+field('secret','Пароль копии','','password',true),'Заменить',async v=>{
 const [d,k,s]=await unlock(raw,v.secret)
 if(before!==saved)fail('Изменения в текущем ежедневнике. Выберите копию заново.')
 if(saved&&raw!==saved&&!confirm('В копии записей: '+d.items.length+'. '+(db?'Сейчас на устройстве: '+db.items.length+'. ':'')+'Заменить ежедневник целиком? Отменить это действие нельзя.'))return
 haResult=null;haRequest='';await commit(d,k,s);if(revision){session.ref=await revisionSlot(session);remember(revision)}else{clearVersions();session=null;}person='';view=0;render();toast('Копия открыта')
 })
}
