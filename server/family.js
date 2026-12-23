'use strict'
const $=s=>document.querySelector(s),esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const tabs={task:'Дела',meal:'Меню',buy:'Купить',team:'Семья',channels:'Связи',account:'Настройки',support:'Поддержка'}
const roles={owner:'Владелец',reader:'Читатель',admin:'Администратор',support:'Специалист',member:'Участник'}
const date=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
const nextWeek=()=>Array.from({length:7},(_,i)=>{let d=new Date();d.setDate(d.getDate()+i);return date(d)})
let dates=nextWeek()
let state,tab='task',day=dates[0],timer,busy=false
const form=$('#add'),fields=form.elements
function msg(text){if($('#batchPanel').open){$('#batchMessage').textContent=text;return}clearTimeout(timer);$('#msg').textContent=text;if(text)timer=setTimeout(()=>$('#msg').textContent='',6500)}
function locked(){
 window.loginUI?.clear()
 window.accountUI?.reset();window.supportUI?.reset()
 $('#recover').reset();$('#recoverPanel').open=false
 $('#filters').querySelectorAll('input,select').forEach(x=>x.value='')
 $('#week').textContent=$('#matches').textContent=''
 tab='task'
 channelCenter.reset()
 if($('#batchPanel').open)closeBatch()
 state=null;$('#board').hidden=$('#logout').hidden=true;$('#auth').hidden=false
 for(const id of ['brief','cards','invite','members','summary'])$('#'+id).textContent=''
 fields.who.innerHTML='';form.reset();$('#join').reset()
}
async function api(a,v={}){
 const r=await fetch('/api/'+a,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(v),signal:AbortSignal.timeout(a==='draft'?50000:a==='supportDraft'?30000:12000)}).catch(e=>{$('#sync').textContent='Нет подтверждения сервера. Проверьте доску перед повтором.';throw e})
 if(r.status===401){locked();return}
 if(r.status===422&&a==='supportDraft')throw Error('Текст может содержать контакты, адрес или секретные данные. Удалите их или разберите список вручную.')
 if(!r.ok&&r.status===400&&['passwordRegister','passwordReset','changePassword','passwordLogin'].includes(a))throw Error('Проверьте логин и пароль. При создании пароля нужно не менее 15 символов.')
 if(!r.ok&&r.status===403&&['passwordLogin','passwordRegister','passwordReset','chatLogin','changePassword'].includes(a))throw Error('Проверьте логин, пароль, раздел входа или срок действия кода.')
 if(!r.ok&&r.status===409&&['passwordRegister','passwordReset','changePassword'].includes(a))throw Error('Логин или имя недоступны. Выберите другое значение.')
 if(!r.ok)throw Error(({422:'Проверьте текст. Семейный фильтр не пропускает это слово или фразу.',503:'Не удалось получить черновик. Повторите позже или заполните строки вручную.',403:'Проверьте приглашение или права доступа.',409:'Имя занято или данные изменились. Закройте окно и обновите доску.',429:'Слишком много запросов. Подождите минуту.',413:'Достигнут лимит записей.'})[r.status]||'Проверьте поля и ключ доступа.')
 return r.json()
}
async function run(fn){
 if(busy)return
 busy=true
 try{await fn()}catch(e){msg(e.name==='NotAllowedError'?'Вход отменён. Проверьте ключ на устройстве.':e.name==='Error'?e.message:'Нет связи или ключ доступа недоступен. Проверьте сеть и браузер.')}finally{busy=false}
}
async function auth(register,recover=false){
 if(!window.PublicKeyCredential)throw Error('Откройте адрес в браузере с поддержкой ключей доступа.')
 const o=await api('start',{portal:window.loginUI?.portal,remember:window.loginUI?.remember(),...recover?{recover:true,code:$('#recover').elements.code.value.trim()}:register?{register,...Object.fromEntries(new FormData($('#join')))}:{}})
 const lib=SimpleWebAuthnBrowser
 const answer=await (register?lib.startRegistration:lib.startAuthentication)({optionsJSON:o.options})
 await api('finish',{id:o.id,answer});window.loginUI?.clear();$('#join').reset();$('#recover').reset();$('#recoverPanel').open=false;await refresh()
}
$('#recover').onsubmit=e=>{e.preventDefault();if(confirm('Заменить ключ доступа и отключить все сеансы и ботов?'))run(()=>auth(true,true))}
$('#login').onclick=()=>run(()=>auth(false))
$('#join').onsubmit=e=>{e.preventDefault();run(()=>auth(true))}
$('#logout').onclick=()=>run(async()=>{await api('logout');location.reload()})
$('#refresh').onclick=()=>run(refresh)
async function refresh(auto=false){
 const data=await api('state')
 if(!data)return
 $('#sync').textContent='Связь с сервером · '+new Date().toLocaleTimeString('ru')
 if(location.pathname==='/admin'&&!data.staff){location.replace('/family');return}
 if(auto&&dates[0]===date(new Date())&&JSON.stringify(data)===JSON.stringify(state))return tab==='channels'?channelCenter.refresh():briefing()
 if(state&&data.id!==state.id)return location.reload()
 if(auto&&($('#batchPanel').open||$('#accountTools').contains(document.activeElement)))return
 if(auto&&document.querySelector('details[open]:not(#effort)'))return msg('Есть изменения. Закончите обсуждение и обновите доску.')
 if(dates[0]!==date(new Date())){const wasToday=day===dates[0];dates=nextWeek();if(wasToday&&!fields.title.value&&!fields.ingredients.value){day=dates[0];if(tab==='meal')fields.day.value=day}}
 if(!state&&data.staff)tab='support'
 state=data
 $('#auth').hidden=true;$('#board').hidden=$('#logout').hidden=false
 draw()
 if(tab==='channels')await channelCenter.refresh()
}
const name=id=>state.people.find(x=>x.id===id)?.name||(id?'Бывший участник':'Все')
function briefing(){
 const box=$('#brief')
 box.hidden=tab!=='task'
 if(box.hidden)return
 const today=date(new Date()),next=new Date()
 next.setDate(next.getDate()+1)
 const tomorrow=date(next)
 const open=state.cards.filter(c=>c.kind==='task'&&!c.done)
 const due=open.filter(c=>c.day&&c.day<=tomorrow).sort((a,b)=>a.day.localeCompare(b.day))
 const mine=due.filter(c=>c.who===state.id)
 const free=due.filter(c=>!c.who&&c.status!=='waiting')
 const rows=[...mine,...free].sort((a,b)=>a.day.localeCompare(b.day))
 const inbox=state.cards.filter(c=>c.status==='waiting'&&c.recipient===state.id)
 const issues=open.filter(c=>c.status&&c.status!=='waiting'&&(c.author===state.id||c.sender===state.id))
 box.innerHTML=(inbox.length?'<p>Ждут вашего ответа · '+inbox.length+' (дела и покупки)</p>':'')+(issues.length?'<p>Нужно договориться · '+issues.length+'</p>':'')+'<h2>Сегодня и завтра</h2><small>Мои дела · '+mine.length+' &nbsp; Без исполнителя · '+free.length+'</small>'+
 (rows.slice(0,3).map(c=>'<p><b>'+(c.day<today?'Просрочено '+c.day.split('-').reverse().join('.'):c.day===today?'Сегодня':'Завтра')+'</b> · '+(c.who?'Моё':'Общее')+'<br>'+esc(c.title)+'</p>').join('')||'<p>Срочных дел для вас и свободных задач нет.</p>')+
 (rows.length>3?'<small>Ещё '+(rows.length-3)+' в списке ниже</small>':'')+
 '<div class="row">'+state.people.filter(x=>x.role!=='reader').map(x=>'<small>'+esc(x.name)+' · '+due.filter(c=>c.who===x.id).length+'</small>').join('')+'</div>'
}
function draw(){
 briefing()
 const {role,people,id,cards,comments}=state,read=role==='reader'
 $('h1').textContent=state.staff?'Центр поддержки':'Вместе'
 $('#summary').textContent=name(id)+' · '+roles[role]+(state.staff?'':' · открытых дел '+cards.filter(c=>c.kind==='task'&&!c.done).length)
 $('#nav').innerHTML=Object.entries(tabs).filter(([k])=>!state.staff||['support','account'].includes(k)).map(([k,t])=>'<button data-tab="'+k+'" class="'+(tab===k?'primary':'')+'"'+(tab===k?' aria-current="page"':'')+'>'+t+'</button>').join('')
 $('#channels').hidden=tab!=='channels'
 $('#accountTools').hidden=tab!=='account';$('#supportTools').hidden=tab!=='support'
 $('#plan').hidden=!['task','meal','buy'].includes(tab);$('#team').hidden=tab!=='team';$('#admin').hidden=role!=='owner'||!!state.authInfo?.chat
 $('#members').innerHTML=people.map(x=>'<p>'+esc(x.name)+' · '+roles[x.role]+(role==='owner'&&!state.authInfo?.chat&&x.id!==id?' <button data-remove="'+x.id+'">Отключить</button>':'')+'</p>').join('')
 if(tab==='account'){window.accountUI?.draw();window.loginUI?.settings()}
 if(tab==='support')window.supportUI?.draw()
 if($('#plan').hidden){$('#cards').textContent='';return}
 $('#quickTools').querySelectorAll('button').forEach((b,i)=>{if(i<2)b.hidden=tab==='buy'})
 $('#batchOpen').hidden=read
 $('#weeklyPlan').hidden=read||tab!=='task'
 $('#batchOpen').textContent=tab==='meal'?'Покупки на 7 дней':'Вставить список'
 $('#effort').hidden=tab!=='task';$('#hintOffer').hidden=tab==='meal'
 $('#compose').hidden=read
 const old=fields.who.value
 fields.who.innerHTML='<option value="">Все</option>'+people.filter(p=>p.role!=='reader').map(x=>'<option value="'+x.id+'">'+esc(x.name)+'</option>').join('')
 if(people.some(p=>p.id===old))fields.who.value=old
 fields.title.placeholder=({task:'Что нужно сделать?',buy:'Какой продукт нужен?',meal:'Что приготовим?'})[tab]||''
 fields.ingredients.hidden=tab!=='meal';fields.day.hidden=tab==='buy'
 fields.day.required=tab==='meal'
 $('#mealDate').hidden=tab!=='meal'
 $('#viewDay').value=day
 $('#week').innerHTML=tab!=='meal'?'':dates.map(d=>'<button class="'+(d===day?'primary':'')+'" data-day="'+d+'">'+new Date(d+'T12:00').toLocaleDateString('ru',{weekday:'short'})+'<br>'+d.slice(-2)+(cards.some(c=>c.kind==='meal'&&c.day===d)?' •':'')+'</button>').join('')
 const query=$('#findCard').value.trim().toLowerCase(),scope=$('#scope').value,order=$('#order').value
 const base=cards.filter(c=>c.kind===tab&&(tab!=='meal'||c.day===day))
 const list=base.filter(c=>[c.title,c.ingredients,name(c.who)].join(' ').toLowerCase().includes(query)&&
  (!scope||({inbox:c.status==='waiting'&&c.recipient===id,reply:c.status==='waiting'&&c.sender===id,resolve:c.status&&c.status!=='waiting',mine:c.who===id,free:!c.who&&c.status!=='waiting',open:!c.done,late:!c.done&&c.day&&c.day<date(new Date()),done:!!c.done})[scope]))
 if(order!=='new')list.sort((a,b)=>order==='name'?a.title.localeCompare(b.title,'ru'):a.done-b.done||(a.day||'z').localeCompare(b.day||'z'))
 $('#matches').textContent=query||scope?'Показано '+list.length+' из '+base.length:''
 if(base.length&&!list.length){$('#cards').textContent='Совпадений нет. Измените запрос или сбросьте фильтры.';return}
 $('#cards').innerHTML=list.map(c=>{
 const notes=comments.filter(n=>n.card===c.id)
 const tool=(a,t)=>'<button data-cmd="'+a+'">'+t+'</button>'
 return '<article data-id="'+c.id+'"><div class="row"><div><small>'+esc(name(c.who))+(c.day?' · '+c.day.split('-').reverse().join('.'):'')+'</small><h3 class="'+(c.done?'done':'')+'">'+esc(c.title)+'</h3>'+timing(c)+'</div>'+(read||c.status==='waiting'||(c.kind!=='meal'&&c.who&&c.who!==id)?(c.done?'✓':''):tool('toggle',c.done?'Вернуть':'Готово'))+'</div>'+
 responseTools(c,tool,read)+
 (c.ingredients?'<p>'+esc(c.ingredients)+'</p>'+(read?'':tool('shop','В список покупок')):'')+
 '<details><summary>Обсуждение · '+notes.length+'</summary><small>Добавил(а) '+esc(name(c.author))+'</small>'+notes.map(x=>'<p><b>'+esc(name(x.author))+'</b> '+esc(x.body)+'</p>').join('')+
 (read?'':'<form><input required aria-label="Комментарий" maxlength="280" placeholder="Комментарий"><button>Отправить</button></form>')+
 (role==='owner'||id===c.author?tool('delete','Удалить запись'):'')+'</details></article>'
 }).join('')||'<section><h3>'+({task:'Список дел пуст',buy:'Покупок пока нет',meal:'На эту дату меню не составлено'})[tab]+'</h3><p>'+(read?'Новые записи появятся здесь, когда семья их добавит.':({task:'Добавьте первое дело. Если оставить «Все», любой участник сможет взять его на себя.',buy:'Добавьте продукт выше или откройте «Меню» и соберите покупки на неделю.',meal:'Добавьте блюдо и перечислите ингредиенты через запятую, чтобы перенести их в покупки.'})[tab])+'</p></section>'
}
let requestId
form.addEventListener('input',()=>requestId=null)
form.addEventListener('reset',()=>requestId=null)
form.onsubmit=e=>{e.preventDefault();run(async()=>{
 const data=Object.fromEntries(new FormData(form))
 if(tab==='buy')data.day=''
 data.minutes=+data.minutes;data.travel=+data.travel
 requestId??=crypto.randomUUID()
 if(!await api('add',{kind:tab,...data,actor:state.id,requestId}))return
 form.reset();$('#effort').open=false;if(tab==='meal')fields.day.value=day;await refresh()
})}
function update(el,cmd,text){
 const id=el.closest('article').dataset.id,rev=state.cards.find(x=>x.id===id).rev
 if(['offer','reschedule'].includes(cmd))return editRequest(state.cards.find(x=>x.id===id),cmd)
 run(async()=>{const r=await api(cmd,{id,rev,text,actor:state.id});if(cmd==='shop')msg('Добавлено в покупки — '+r.count);await refresh()})
}
$('#cards').onsubmit=e=>{e.preventDefault();update(e.target,'comment',e.target.querySelector('input').value)}
$('#board').onclick=e=>{
 const {cmd,remove,role,tab:t,day:d}=e.target.dataset
 if(busy)return
 if(t&&t!==tab){
 if((fields.title.value||fields.ingredients.value)&&!confirm('Сбросить черновик?'))return
 if(tab==='channels')channelCenter.reset()
 if(tab==='account')window.accountUI?.reset()
 if(tab==='support')window.supportUI?.reset()
 $('#filters').querySelectorAll('input,select').forEach(x=>x.value='')
 form.reset();tab=t;if(tab==='meal')fields.day.value=day;draw()
 $('#nav [aria-current]').focus({preventScroll:true})
 if(tab==='channels')run(channelCenter.refresh)
 }
 if(d){if(d!==day&&(fields.title.value||fields.ingredients.value)&&!confirm('Изменить дату для черновика?'))return;day=d;fields.day.value=d;draw();fields.title.focus()}
 if(cmd&&(cmd!=='delete'||confirm('Удалить запись и обсуждение?')))update(e.target,cmd)
 if(role)run(async()=>{$('#invite').textContent=(await api('invite',{role})).code})
 if(remove&&confirm('Отключить участника и завершить его сеансы?'))run(async()=>{await api('remove',{id:remove});await refresh()})
}
$('#viewDay').onchange=e=>{
 if(!e.target.value){e.target.value=day;return}
 if((fields.title.value||fields.ingredients.value)&&!confirm('Изменить дату для черновика?')){e.target.value=day;return}
 day=e.target.value;fields.day.value=day;draw()
}
fields.day.onchange=()=>{if(tab==='meal'&&fields.day.value){day=fields.day.value;draw()}}
setInterval(()=>{if(state&&!document.hidden)run(()=>refresh(true))},10000)
document.addEventListener('visibilitychange',()=>{if(document.hidden){window.accountUI?.hide();$('#invite').textContent='';channelCenter.hideCodes()}else if(state)run(()=>refresh(true))})
run(refresh)

function timing(c){
 if(c.kind!=='task')return ''
 let text=c.minutes+' мин'+(c.travel?' + '+c.travel+' мин на дорогу':'')
 if(c.atTime){
  text+=' · к '+c.atTime
  if(c.travel){
   const [h,m]=c.atTime.split(':').map(Number),t=h*60+m-c.travel
   text+=' · выезд '+new Date((1440+t)*60000).toISOString().slice(11,16)+(t<0?' накануне':'')
  }
 }
 return '<small class="timing">'+text+'</small>'
}
function responseTools(c,tool,read){
 if(c.done||c.kind==='meal')return ''
 const mine=c.who===state.id,manage=c.author===state.id||state.role==='owner'
 const waiting=c.status==='waiting'
 let html=''
 if(waiting){
  html='<p class="offer">Ждём ответа · '+esc(name(c.recipient))+' до '+new Date(c.untilMs).toLocaleString('ru')+'<br>Предложил(а) '+esc(name(c.sender))+'</p>'
  if(!read&&c.recipient===state.id)html+=tool('accept','Беру')+tool('decline','Не смогу')
  if(!read&&(state.role==='owner'||c.sender===state.id))html+=tool('cancelOffer','Отменить предложение')
 }else{
  if(c.status)html+='<p class="offer">'+({declined:'Получен отказ',expired:'Время ответа истекло',cancelled:'Предложение отменено'})[c.status]+' · Нужно договориться</p>'
  if(!read){
   if(!c.who)html+=tool('claim','Беру на себя')
   if(mine)html+=tool('release','Вернуть всем')
   if(!c.who&&manage&&state.people.some(p=>p.id!==state.id&&p.role!=='reader'))html+=tool('offer','Предложить')
  }
 }
 if(!read&&c.kind==='task'&&(mine||(!c.who&&manage)))html+=tool('reschedule','Изменить время')
 return html
}
function editRequest(c,cmd){
 const actor=state.id,off=cmd==='offer'
 batchShow(off?'Кому предложить?':'Когда и сколько времени?', '<p>'+esc(c.title)+'</p>'+
 (off?'<label>Участник<select id="offerTo">'+state.people.filter(p=>p.id!==actor&&p.role!=='reader').map(p=>'<option value="'+p.id+'">'+esc(p.name)+'</option>').join('')+'</select></label><label>Ответ до (ваше время)<input id="until" required type="datetime-local"></label>':
 '<label>Дата<input type="date" id="newDay" value="'+(c.day||dates[0])+'"></label><label>Начало (время семьи)<input type="time" id="newTime" value="'+c.atTime+'"></label><label>Длительность, мин<input id="length" type="number" min="1" max="1440" value="'+c.minutes+'"></label><label>Дорога, мин<input id="ride" type="number" min="0" max="720" value="'+c.travel+'"></label><p>Меняется только это дело. Старое предложение будет снято.</p>')+
 '<button class="primary" id="sendChange">'+(off?'Предложить':'Сохранить')+'</button>')
 if(off){const d=new Date(Date.now()+3600000);$('#until').value=date(d)+'T'+d.toTimeString().slice(0,5)}
 $('#sendChange').onclick=()=>run(async()=>{
  const v=off?{to:$('#offerTo').value,until:Date.parse($('#until').value)}:{day:$('#newDay').value,atTime:$('#newTime').value,minutes:+$('#length').value,travel:+$('#ride').value}
  if(off&&!(v.until>Date.now()&&v.until<=Date.now()+604800000))return batchError('Выберите будущий срок в пределах недели.')
  if(!off&&(!v.day||!v.minutes||!$('#length').checkValidity()||!$('#ride').checkValidity()))return batchError('Проверьте дату и минуты.')
  if(await api(cmd,{id:c.id,rev:c.rev,actor,...v})){closeBatch();await refresh()}
 })
}
