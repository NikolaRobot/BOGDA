// BOGDA: plans, dependencies, weekly insights and optional connections.
const areas={'':'Без раздела','family':'Семья','home':'Дом','kids':'Дети','work':'Работа','self':'Для себя','health':'Здоровье','money':'Платежи и документы'}
const projects=()=>db.projects||[]
const projectName=id=>projects().find(p=>p.id===id)?.title||''
const actionable=x=>taskKinds.includes(x.kind)
const indices=new WeakMap()
function dependency(x){
 if(!x.after)return null
 if(!indices.has(db.items))indices.set(db.items,new Map(db.items.map(i=>[i.id,i])))
 return indices.get(db.items).get(x.after)
}
const blocked=x=>!x.done&&!!dependency(x)&&!dependency(x).done
const matchesPerson=x=>!person||!x.owner||x.owner===person
const mins=x=>Number(x.minutes||0)
function durationText(n){return n>=60?Math.floor(n/60)+' ч'+(n%60?' '+n%60+' мин':''):n+' мин'}
function spanOf(x){if(!x.time)return null;const a=x.time.split(':').map(Number),start=a[0]*60+a[1];return [start,start+(mins(x)||30)]}
function overlaps(a,b){
 if(!a.time||!b.time||!a.day||!b.day||a.owner&&b.owner&&a.owner!==b.owner)return false
 const A=intervalOf(a),B=intervalOf(b)
 return A[0]<B[1]&&B[0]<A[1]
}
function canChain(items){
 const by=new Map(items.map(i=>[i.id,i])),checked=new Set()
 for(const item of items){
 if(!item.after||checked.has(item.id))continue
 let x=item
 const path=new Set()
 while(x.after&&!checked.has(x.id)){
 if(path.has(x.id)||!actionable(x))return false
 path.add(x.id);x=by.get(x.after)
 if(!x||!actionable(x))return false
 }
 for(const id of path)checked.add(id)
 }
 return true
}
function taskFields(x){
 const lengths={'0':'Не указана','2':'2 минуты','5':'5 минут','10':'10 минут','15':'15 минут','20':'20 минут','30':'30 минут','45':'45 минут','60':'1 час','90':'1,5 часа','120':'2 часа','180':'3 часа','240':'4 часа','480':'8 часов'};if(mins(x)&&!lengths[x.minutes])lengths[x.minutes]=durationText(mins(x))
 const owners=Object.fromEntries([['','Не связано'],...db.items.filter(i=>actionable(i)&&i.id!==x.id&&(!i.done||i.id===x.after)).map(i=>[i.id,i.title.slice(0,100)+(i.done?' ✓':'')])])
 return '<details class="advanced" '+(db.skin||x.cluster||x.after||x.project||x.area||x.minutes?'open':'')+'><summary>Раздел, время и связи</summary>'+
 scenarioFields(x)+select('area','Сфера жизни',areas,x.area||'')+
 select('minutes',db.skin?wording('Время'):'Планируемая длительность',lengths,String(x.minutes||0))+
 select('project','Цель / проект',Object.fromEntries([['','Без цели'],...projects().map(p=>[p.id,p.title])]),x.project||'')+
 select('after','Начать после',owners,x.after||'')+'<small>Следующий шаг станет доступен, когда предварительное дело будет завершено. Дата не меняется автоматически.</small></details>'
}
function deleteItem(x){
 const dependent=db.items.filter(i=>i.after===x.id)
 const extra=dependent.length?' Связи ('+dependent.length+') будут сняты.':''
 if(!confirm('Убрать «'+x.title+'»?'+extra))return
 return change(db.items.filter(i=>i.id!==x.id).map(i=>i.after===x.id?{...i,after:'',edited:true}:i),'Запись удалена')
}
function goalEdit(p={}){
 dialog(p.id?'Изменить цель':'Новая цель',field('title','Название цели',p.title,'text',true)+field('day','Желаемый срок',p.day,'date')+
 '<label>Зачем это нужно<textarea name="note" maxlength="500">'+esc(p.note)+'</textarea></label>'+
 (p.id?btn('goaldelete:'+p.id,'Удалить цель','warn'):''),'Сохранить',v=>{
 const title=v.title.trim()
 if(!title||title.length>100||v.day&&!dateOK(v.day))fail('Название до 100 символов и корректная дата')
 const next={id:p.id||uuid(),title,day:v.day,note:v.note}
 return commit({...db,projects:p.id?projects().map(q=>q.id===p.id?next:q):[...projects(),next]})
 })
}
function removeGoal(id){
 if(!confirm('Удалить цель? Все связанные задачи сохранятся в делах.'))return
 return commit({...db,projects:projects().filter(p=>p.id!==id),items:db.items.map(i=>i.project===id?{...i,project:''}:i)})
}
function goalPage(){
 let h='<p class="sub">От идеи к небольшим шагам. Создайте цель, затем добавьте дела в нужном порядке.</p><div class="wrap">'+btn('goalnew','+ Цель','primary')+btn('template','Готовые сценарии','pill')+'</div>'
 for(const p of projects()){
 const a=db.items.filter(i=>i.project===p.id&&actionable(i)),n=a.filter(i=>i.done).length,ready=a.filter(i=>!i.done&&!blocked(i)),percent=a.length?Math.round(n*100/a.length):0
 h+='<section class="goal"><div class="bar"><div><h2>'+esc(p.title)+'</h2><small>'+esc(p.day?fmt(p.day):'Без срока')+'</small></div>'+btn('goedit:'+p.id,'Изменить','flat')+'</div>'+
 (p.note?'<p class="sub">'+esc(p.note)+'</p>':'')+
 '<progress max="100" value="'+percent+'" aria-label="Прогресс цели"></progress><div class="bar"><small>'+n+' из '+a.length+' шагов</small><strong>'+percent+'%</strong></div>'+
 (ready.length?'<small>Следующий шаг</small>'+row(ready.sort(focusOrder)[0]):a.length&&n===a.length?'<p>Цель выполнена.</p>':'')+
 '<div class="wrap">'+btn('goalstep:'+p.id,'+ Шаг','pill')+btn('goalopen:'+p.id,'Все шаги')+'</div></section>'
 }
 return h+(projects().length?'':'<section class="empty"><h2>Что хочется организовать?</h2><p>Отпуск, поступление в школу, ремонт, собственный проект.</p>'+btn('template','Выбрать сценарий','pill')+'</section>')
}
const templates=[
 {title:'Спокойное утро',desc:'Накануне вечером и утром',area:'kids',steps:[['Подготовить одежду и рюкзак',0,'20:00',15],['Собрать завтрак и перекус',1,'07:00',20],['Проверить расписание и выехать',1,'08:00',10]]},
 {title:'Семейная поездка',desc:'Спланировать отпуск по шагам',area:'family',steps:[['Выбрать даты',0,'',30],['Согласовать маршрут и бюджет',1,'',45],['Проверить документы',2,'',20],['Собрать вещи',4,'',60]]},
 {title:'Дом без аврала',desc:'Небольшие дела на несколько дней',area:'home',steps:[['Разобрать запасы и список покупок',0,'',20],['Закупить необходимое',1,'',45],['Распределить бытовые дела',2,'',15]]},
 {title:'Неделя для себя',desc:'Запланировать отдых и личные цели',area:'self',steps:[['Выбрать время на личные планы',0,'',15],['Побыть наедине или прогуляться',1,'',30],['Подвести итоги недели',6,'',15]]},
 {title:'Документы под контролем',desc:'Сроки без хранения номеров документов',area:'money',steps:[['Проверить ближайшие платежи и сроки',0,'',20],['Подготовить нужные документы',1,'',30],['Записаться или оплатить',2,'',20]]}
]
function templateDialog(){
 dialog('Готовые сценарии','<p class="sub">Добавьте один набор дел. Измените даты, участников и связи после создания.</p>'+templates.map((t,i)=>'<section><strong>'+esc(t.title)+'</strong><small>'+esc(t.desc)+' · '+t.steps.length+' шага</small>'+btn('usetemplate:'+i,'Добавить','pill')+'</section>').join(''))
}
function chooseTemplate(i){
 const t=templates[i];if(!t)return
 dialog(t.title,field('day','Дата начала',today(),'date',true)+select('owner','Ответственный',Object.fromEntries([['','Все'],...db.people.map(p=>[p,p])]),person)+'<small>'+esc(t.steps.map(s=>s[0]).join(' → '))+'</small>','Создать цель',v=>{
 if(!dateOK(v.day))fail('Проверьте дату')
 const goal={id:uuid(),title:t.title,day:plus(v.day,t.steps[t.steps.length-1][1]),note:t.desc}
 let after=''
 const items=t.steps.map(([title,days,time,minutes])=>{
 const item={id:uuid(),kind:'task',title,day:plus(v.day,days),time,minutes,after,area:t.area,project:goal.id,owner:v.owner}
 after=item.id;return item
 })
 view=7;return commit({...db,projects:[...projects(),goal],items:[...db.items,...items]})
 })
}
function weekStats(items,t=today()){
 const dates=Array.from({length:7},(_,i)=>plus(t,i-6))
 const work=items.filter(actionable),done=work.filter(i=>i.done&&i.completed>=dates[0]&&i.completed<=t)
 const overdue=work.filter(i=>!i.done&&i.day<t)
 const upcoming=work.filter(i=>!i.done&&i.day>=t&&i.day<=plus(t,6))
 return {dates,done,overdue,upcoming,minutes:upcoming.reduce((n,i)=>n+mins(i),0),self:done.filter(i=>i.area==='self'),blocked:work.filter(blocked)}
}
function insights(){
 const items=db.items.filter(matchesPerson),s=weekStats(items),counts=s.dates.map(d=>s.done.filter(i=>i.completed===d).length),max=Math.max(1,...counts)
 const todayItems=items.filter(i=>actionable(i)&&!i.done&&i.day<=today()&&!blocked(i))
 const untimed=s.upcoming.filter(i=>!mins(i)).length
 const members=person?[person,'']: [...db.people,'']
 return '<p class="sub">Неделя в цифрах · '+fmt(s.dates[0],{day:'numeric',month:'short'})+' — '+fmt(today(),{day:'numeric',month:'short'})+'</p>'+
 '<div class="kpis">'+kpi('Выполнено',s.done.length,'за 7 дней')+kpi('Просрочено',s.overdue.length,'сейчас')+kpi('Время по плану',durationText(s.minutes),'на 7 дней вперёд')+kpi('Для себя',s.self.length,'выполненных дел')+'</div>'+
 '<section><h2>Ритм недели</h2><div class="weekbars" aria-label="Выполнено по дням">'+s.dates.map((d,i)=>'<div><strong>'+counts[i]+'</strong><div class="track"><div style="height:'+Math.round(counts[i]/max*100)+'%"></div></div><small>'+fmt(d,{weekday:'short'})+'</small></div>').join('')+'</div></section>'+
 '<section><h2>Распределение дел</h2><small>Незавершённые дела на ближайшие 7 дней. '+untimed+' без оценки времени.</small>'+
 members.map(p=>{const a=s.upcoming.filter(i=>(i.owner||'')===p),n=a.reduce((sum,i)=>sum+mins(i),0);return '<div class="loadrow"><div class="bar"><strong>'+esc(p||'Общие')+'</strong><small>'+numTasks(a.length)+' · '+durationText(n)+'</small></div><progress aria-label="'+esc(p||'Общие')+'" max="'+Math.max(1,s.upcoming.length)+'" value="'+a.length+'"></progress></div>'}).join('')+'</section>'+
 '<section><h2>Следующее улучшение</h2><p>'+(s.overdue.length?'Перенесите или распределите просроченные дела.':s.blocked.length?'Проверьте шаги, которые ожидают другие дела.':todayItems.length>5?'Выберите пять важных дел, остальные запланируйте на позже.':'Запланируйте время для себя или семьи.')+'</p>'+
 '<div class="wrap">'+btn('page:1','Посмотреть дела','pill')+btn('reflection','Заметка недели')+btn('share:summary','Поделиться итогом')+'</div>'+
 (db.reflection?'<small class="reflection">'+esc(db.reflection)+'</small>':'')+'</section>'+
 fold(s.overdue,'Просроченные дела')+fold(s.blocked,'Ожидают предыдущий шаг')
}
function kpi(label,value,sub){return '<section class="kpi"><small>'+esc(label)+'</small><strong>'+esc(value)+'</strong><small>'+esc(sub)+'</small></section>'}
function reflection(){
 dialog('Заметка недели','<label>Что упростить на следующей неделе?<textarea name="reflection" rows="4" maxlength="1000">'+esc(db.reflection)+'</textarea></label>','Сохранить',v=>commit({...db,reflection:v.reflection}))
}
function extraMenu(){
 return '<div class="hub">'+hubCard('settings','connect','Настройки','Вид, текст, время и сортировка')+hubCard('year','chart','План на год','Выбрать сценарии для календаря')+hubCard('family','users','Вместе','Семейная доска и меню')+hubCard('page:4','users','Дети','Школа, секции, даты')+hubCard('page:7','goals','Цели','Проекты и шаги')+hubCard('page:6','chart','Ритм','Нагрузка и итоги')+hubCard('page:8','connect','Подключения','Сервисы и умный дом')+'</div>'
}
const glyphs={users:'M4 21v-2a7 7 0 0 1 14 0v2M16 7a5 5 0 1 1-10 0 5 5 0 1 1 10 0M22 21v-2a6 6 0 0 0-3-5',goals:'M3 21V3m1 1h15l-4 5 4 5H4',chart:'M3 3v18h18M8 16v-4m5 4V7m5 9V4',connect:'M8 16l-2 2a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0m4 0l2-2a4 4 0 0 1 6 6l-4 4a4 4 0 0 1-6 0m-6-2 6-6'}
function hubCard(act,icon,title,sub){return '<button data-act="'+act+'" class="hubcard"><svg width="25" height="25" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.65" stroke-linecap="round"><path d="'+glyphs[icon]+'"/></svg><span><strong>'+title+'</strong><small>'+sub+'</small></span></button>'}
function shareDialog(type){
 let content=''
 if(type==='shopping'){
 const a=db.items.filter(i=>i.kind==='buy'&&!i.done&&matchesPerson(i))
 content='Список покупок · BOGDA\n'+a.map(i=>'• '+i.title+(i.qty?' — '+i.qty:'')).join('\n')
 }else{
 const s=weekStats(db.items.filter(matchesPerson))
 content='Моя неделя с BOGDA\nВыполнено дел: '+s.done.length+'\nЛичных дел: '+s.self.length+'\nСемья в своём ритме.'
 }
 dialog('Поделиться','<p class="sub">Проверьте текст. Он будет передан выбранному приложению только по вашей команде. Имена, заметки и календарь автоматически не включаются.</p><label>Текст<textarea id="shareText" rows="7" maxlength="3000">'+esc(content.slice(0,3000))+'</textarea></label><div class="wrap">'+btn('sharecopy','Копировать','primary')+btn('sharenative','Поделиться')+btn('sharetelegram','Telegram')+btn('sharewhatsapp','WhatsApp')+'</div>')
}
async function copyText(text){
 if(navigator.clipboard?.writeText){try{await navigator.clipboard.writeText(text);toast('Скопировано');return}catch{}}
 const box=$('#shareText');if(box){box.focus();box.select();if(document.execCommand('copy')){toast('Скопировано');return}}
 fail('Выделите текст и нажмите Ctrl+C.')
}
function external(url){
 if(!confirm('Открыть внешний сервис? Применяются его условия и настройки приватности.'))return
 if(desktop){window.chrome.webview.postMessage({type:'openExternal',url});return}
 if(window.FamilyFiles){window.FamilyFiles.postMessage(JSON.stringify({action:'external',url}));return}
 const link=document.createElement('a');link.href=url;link.target='_blank';link.rel='noopener noreferrer';link.click()
}
function sendShare(type){
 const text=$('#shareText').value.trim()
 if(!text)fail('Введите текст')
 if(type==='sharecopy')return copyText(text)
 if(type==='sharenative'){
 if(navigator.share)return navigator.share({text}).catch(e=>{if(e.name!=='AbortError')fail('Системное меню недоступно. Скопируйте текст.')})
 return copyText(text)
 }
 if(type==='sharetelegram')return external('https://t.me/share/url?url=&text='+encodeURIComponent(text))
 return external('https://wa.me/?text='+encodeURIComponent(text))
}
let haResult=null,haRequest=''
function connections(){
 const d=db.home||{}
 return '<section><h2>Семья и облако</h2><p class="sub">Обмен зашифрованной копией через Supabase по вашей команде.</p>'+btn('cloud','Подключить Supabase','pill')+'</section>'+
 '<section><h2>Календарь и общение</h2><div class="wrap">'+btn('ics','Экспорт .ics')+btn('ical','Импорт .ics')+btn('share:shopping','Список покупок')+btn('share:summary','Итоги недели')+'</div><small>Импортируйте отдельные события из Google или Apple Calendar через файл .ics. Отправить сообщение можно через системное меню, Telegram или WhatsApp. Автоматической отправки нет.</small></section>'+
 '<section><h2>Умный дом</h2><p class="sub">Home Assistant · '+(d.url?'адрес сохранён':'не настроен')+'</p><div class="wrap">'+btn('homeconfig',d.url?'Настроить':'Добавить Home Assistant','pill')+(d.url?btn('homeopen','Открыть панель'):'')+(desktop&&d.url?btn('homeread','Проверить устройства'):'')+'</div>'+
 (desktop?'<small>В Windows можно запрашивать состояние выбранных устройств по HTTPS. Токен вводится на один запрос. Команды устройствам не отправляются.</small>':'<small>В этой версии доступна ссылка на панель дома. Чтение состояний — в Windows EXE.</small>')+
 (haResult?'<div class="devices">'+haResult.map(r=>'<div class="bar"><strong>'+esc(r.entity)+'</strong><span class="badge">'+esc(r.state)+'</span></div>').join('')+'</div>':'')+'</section>'
}
function httpsOrigin(s){
 try{const u=new URL(s);if(u.protocol!=='https:'||u.username||u.password||u.pathname!=='/'||u.search||u.hash||!u.hostname)return '';return u.origin}catch{return ''}
}
function homeConfig(){
 const d=db.home||{}
 dialog('Home Assistant',field('url','Адрес HTTPS (например https://home.example.com)',d.url,'url',true)+
 '<label>ID устройств, по одному в строке<textarea name="entities" rows="4" maxlength="500" placeholder="sensor.living_room_temperature&#10;binary_sensor.front_door">'+esc((d.entities||[]).join('\n'))+'</textarea></label>'+
 '<small>Можно указать до 10 entity_id. Адрес хранится в зашифрованном ежедневнике. Для чтения требуется действующий HTTPS-сертификат и токен Home Assistant.</small>'+
 (d.url?btn('homeforget','Удалить подключение','warn'):''),'Сохранить',v=>{
 const url=httpsOrigin(v.url.trim()),entities=[...new Set(v.entities.split(/[\s,;]+/).map(s=>s.trim()).filter(Boolean))]
 if(!url||entities.length>10||entities.some(i=>!entityOK(i)))fail('Проверьте HTTPS-адрес и ID устройств (домен.название)')
 haResult=null;haRequest='';return commit({...db,home:{url,entities}})
 })
}
const entityOK=s=>typeof s==='string'&&s.length<=120&&/^[a-z][a-z0-9_]*\.[a-z0-9_]+$/.test(s)
function homeRead(){
 if(haRequest)fail('Подождите завершения текущего запроса')
 if(!desktop||!db.home?.entities?.length)fail('Укажите устройства в настройках')
 const d=db.home
 dialog('Проверить устройства','<label>Токен Home Assistant<input name="token" type="password" autocomplete="off" required maxlength="2000"></label>'+'<small>Токен будет передан только на '+esc(d.url)+'. Токен может иметь широкие права в Home Assistant — создайте отдельную учётную запись с наименьшими доступными правами. BOGDA использует только GET /api/states. Токен не сохраняется.</small>','Запросить',v=>{
 const token=v.token.trim()
 if(!token||token.length>2000)fail('Проверьте токен')
 modal.querySelector('[name=token]').value='';haRequest=uuid()
 window.chrome.webview.postMessage({type:'haRead',request:haRequest,url:d.url,entities:d.entities,token})
 modal.close();toast('Запрашиваю состояния…');const id=haRequest;setTimeout(()=>{if(haRequest===id){haRequest='';toast('Время ожидания истекло. Проверьте подключение.')}},25000)
 })
}
if(desktop)window.chrome.webview.addEventListener('message',e=>{
 const m=e.data
 if(!db||m?.type!=='haResult'||m.request!==haRequest)return
 haRequest=''
 if(m.error){toast('Не удалось получить состояния. Проверьте сертификат, адрес и токен.');return}
 haResult=Array.isArray(m.states)?m.states.filter(r=>entityOK(r.entity)&&typeof r.state==='string').slice(0,10):[]
 if(view===8&&!modal.open)render()
 toast('Состояния получены')
})
