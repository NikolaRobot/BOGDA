// Shared navigation, today and week views. No requests or remote fonts.
const shapes={
 shtab:'M2 10v4m3-7v10m3-12v14m0-7h8m0-7v14m3-12v10m3-7v4',
 project:'M3 3h18v18H3zM9 3v18M15 3v18M5 7h2m4 4h2m4 4h2',
 orchestra:'M9 17V6l12-3v11M9 17a3 3 0 1 1-3-3h3m12 0a3 3 0 1 1-3-3h3',
 search:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0m-2 6 6 6',
 lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 15v2',
 audio:'M3 10v4m4-9v14m5-17v20m5-16v12m4-8v4',
 heart:'M12 21 3.5 12.5C-2 6 6 0 12 6c6-6 14 0 8.5 6.5z',
 add:'M12 5v14M5 12h14', bell:'M5 10a7 7 0 0 1 14 0v4l2 3H3l2-3zM10 20q2 3 4 0',
 send:'M3 4L22 12 3 20 6 12zM6 12h16',next:'M9 5l7 7-7 7',back:'M15 5l-7 7 7 7', check:'M4 12l5 5 11-11',
 clock:'M22 12a10 10 0 1 0-20 0 10 10 0 1 0 20 0m-10-6v6l4 2',moon:'M21 13a9 9 0 1 1-10-10 8 8 0 0 0 10 10Z',
 mic:'M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0m-7 7v4m-4 0h8',
 more:'M4 12h.1m7.9 0h.1m7.9 0h.1',grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 wait:'M5 3h14M5 21h14M7 3v5l5 4 5-4V3m0 18v-5l-5-4-5 4v5',
 ...glyphs
}
function symbol(n,w=20){
 const p=shapes[n]||icons[n]||shapes.grid
 return '<svg aria-hidden="true" width="'+w+'" height="'+w+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+(n==='more'?4:1.8)+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+p+'"/></svg>'
}
function tool(act,label,g,c='',hide=false){
 return '<button type="button" class="tool '+c+'" aria-label="'+esc(label)+'" title="'+esc(label)+'" data-act="'+esc(act)+'">'+symbol(g)+(hide?'':'<span>'+esc(label)+'</span>')+'</button>'
}
const narrow=matchMedia('(max-width:1049px)')
function navigation(){
 const order=narrow.matches?[0,1,2,3,5]:[0,1,2,3,4,7,6,8,5]
 nav.innerHTML=order.map(i=>{
 const current=view===i||narrow.matches&&i===5&&view>=4
 return '<button type="button" data-act="page:'+i+'" '+(current?'class="active" aria-current="page"':'')+'>'+symbol(({5:'grid',6:'chart',7:'goals',8:'connect'})[i]||i)+'<span>'+pages[i]+'</span></button>'
 }).join('')
 $('#tools').innerHTML=tool('find','Найти','search','circle',true)+tool('themebar',db.theme?'Светлая тема':'Тёмная тема',db.theme?0:'moon','circle themeOnly',true)+tool('lock',trial?'Выйти из демо':'Заблокировать','lock','circle',true)
}
narrow.addEventListener('change',()=>{if(db)navigation()})
const shortDay=d=>d===today()?'Сегодня':d===plus(today(),1)?'Завтра':fmt(d,{day:'numeric',month:'short',...(d.slice(0,4)!==today().slice(0,4)?{year:'numeric'}:{})})
const repeatLabel={'1':'Ежедневно','7':'Еженедельно',month:'Ежемесячно',year:'Ежегодно',work:'По будням'}
function itemRow(x){
 const wait=blocked(x),parent=dependency(x),past=!x.done&&x.day&&x.day<today()&&x.kind!=='kid'
 const meta=[zoneName(x),!x.done&&x.stage&&db.skin==='project'?stages[x.stage]:'',wait?'Сначала '+parent.title:'',x.child,x.category,x.area?areas[x.area]:'',x.project?projectName(x.project):'',x.qty,
 x.day?(x.kind==='stock'?'До ':past?'Просрочено · ':'')+shortDay(x.day):'',mins(x)?durationText(mins(x)):'',x.owner,repeatLabel[x.repeat]].filter(Boolean)
 const tick=x.kind==='stock'?btn('use:'+x.id,'−','tick','Использовано'):x.kind==='kid'?symbol('users'):('<button class="tick" data-act="toggle:'+x.id+'" aria-label="'+esc((wait?'Необходим предыдущий шаг для ':x.done?'Вернуть ':db.skin?wording('Выполнить')+' · ':'Завершить ')+x.title)+'"><span>'+(wait?symbol('wait',16):x.done?symbol('check',16):'')+'</span></button>')
 return '<article class="'+(x.done?'done':wait?'blocked':x.priority?'urgent':'')+'">'+tick+'<button class="grow" data-act="edit:'+x.id+'"><strong>'+esc(x.title)+'</strong><small class="'+(past?'warn':'')+'">'+esc(meta.join(' · '))+'</small></button>'+(x.time?'<time class="clock">'+esc(x.time)+'</time>':'')+tool('edit:'+x.id,'Изменить '+x.title,'next','flat',true)+'</article>'
}
function countWord(n,one,few,many){
 return n+' '+(n%100>=11&&n%100<=14?many:n%10===1?one:n%10>=2&&n%10<=4?few:many)
}
const numTasks=n=>countWord(n,'дело','дела','дел')
let weekBase='',calendarMode='month'
function weekStrip(base,a,selected){
 return '<div class="weekstrip">'+Array.from({length:7},(_,i)=>{
 const d=plus(base,i),n=a.filter(x=>x.day===d&&!x.done).length
 return '<button type="button" data-act="agenda:'+d+'" class="'+(selected===d?'chosen':'')+'" aria-label="'+fmt(d)+', '+numTasks(n)+'"><span>'+fmt(d,{weekday:'short'})+'</span><b>'+Number(d.slice(-2))+'</b><i class="'+(n?'has':'')+'"></i></button>'
 }).join('')+'</div>'
}
function weekly(agenda){
 const start=weekBase||today(),end=plus(start,6),a=sorted(agenda.filter(i=>i.day>=start&&i.day<=end))
 const days=Array.from({length:7},(_,i)=>plus(start,i))
 return '<section class="weekbox"><div class="bar">'+tool('shift:-7','Предыдущая неделя','back','flat',true)+'<b>'+shortDay(start)+' — '+shortDay(end)+'</b>'+tool('shift:7','Следующая неделя','next','flat',true)+'</div>'+weekStrip(start,a,day)+'</section>'+days.map(d=>{
 const items=a.filter(x=>x.day===d)
 const n=items.filter(i=>!i.done&&actionable(i)).reduce((n,i)=>n+mins(i),0)
 return '<div class="dayblock" id="d'+d+'"><div class="bar"><h2>'+fmt(d,{weekday:'short',day:'numeric',month:'short'})+'</h2><span class="grow sub">'+(n?durationText(n):'')+'</span>'+tool('plan:'+d,'Событие','add','pill')+'</div>'+(items.length?items.map(row).join(''):'<small>Нет записей</small>')+'</div>'
 }).join('')
}
function planView(a){
 return '<div class="wrap modes">'+btn('mode:month','Месяц',calendarMode==='month'?'primary':'pill')+btn('mode:week','7 дней',calendarMode==='week'?'primary':'pill')+(calendarMode==='week'?btn('shift:0','Сегодня','flat'):'')+'</div>'+(calendarMode==='week'?weekly(a):calendar(a))
}
let briefNow=()=>''
function highlights(a,t,todo,buy,soon,agenda){
 const done=agenda.filter(x=>actionable(x)&&x.done&&x.completed===t),waiting=agenda.filter(x=>x.day<=t&&blocked(x))
 const total=todo.length+done.length+waiting.length
 const timed=sorted(agenda.filter(i=>!i.done&&!blocked(i)&&i.day===t&&i.time))
 const minutes=todo.reduce((n,i)=>n+mins(i),0)
 const percent=total?Math.round(done.length*100/total):0
 const free=agenda.filter(i=>i.day===t&&i.kind==="kid")
 briefNow=()=>{
 const now=new Date(),hh=pad(now.getHours())+':'+pad(now.getMinutes())
 const next=timed.find(i=>i.time>=hh)
 const first=next||todo[0]
 return first?(next?'Дальше в '+next.time+' · ':first.day<t?'Просрочено · ':'')+first.title:waiting.length?'Сначала завершите предыдущие шаги.':free.length?'В календаре есть записи о детях.':'Можно запланировать время для себя.'
 }
 const brief=briefNow()
 const n=buy.filter(x=>!x.done).length
 const tomorrow=agenda.filter(i=>!i.done&&i.day===plus(t,1))
 const urgency=soon.filter(i=>i.day<=t)
 const mainTitle=db.skin?wording('Главный экран'):todo.length?numTasks(todo.length)+' в плане':waiting.length?'Дела в ожидании':free.length?'События сегодня':done.length?'План выполнен':'День свободен'
 const status=total?'Готово '+done.length+' из '+total:'Пока без задач'
 const tip=todo.filter(i=>i.day<t).length

 return '<div class="hero todayhero"><div class="daylabel">'+fmt(t,{weekday:'long',day:'numeric',month:'long'})+'</div><h2>'+mainTitle+'</h2><p id="brief">'+esc(brief)+'</p><div class="wrap">'+tool('relief','Разгрузить день','clock','pill')+tool('styles',skinNames[db.skin]||'Стиль дня',db.skin||'grid','pill')+tool('speak','Слушать','audio','pill')+tool('me','Время для себя','heart','pill')+'</div></div>'+
 '<div class="quick">'+tool('capture','Записать','mic','primary')+tool('new:buy','Купить',3)+tool('new:task','Напомнить','bell')+tool('delegate',wording('Делегировать'),'send')+'</div>'+
 '<aside class="daySide"><section class="overview"><div class="bar"><h2>Моя неделя</h2>'+tool('mode:week','К расписанию','next','flat',true)+'</div>'+weekStrip(t,[...agenda,...a.filter(x=>x.kind==='stock')],t)+
 '<button class="meter" data-act="page:6"><span class="ring" style="--percent:'+percent+'%"><b>'+percent+'%</b></span><span><strong>'+status+'</strong><small>'+(minutes?'Осталось по плану '+durationText(minutes):'Посмотреть итоги недели')+'</small></span>'+symbol('next',16)+'</button></section>'+
 '<section class="attention"><h2>На заметку</h2>'+
 shortcut('guide','goals',trial?'Песочница':'Подсказки',trial?'Четыре уровня':'По текущему плану')+
 shortcut('page:3',3,'Покупки',n?countWord(n,'позиция','позиции','позиций'):'Список пуст')+
 shortcut('notice:soon','clock','Ближайшие даты',soon.length?countWord(soon.length,'запись','записи','записей'):'Без срочных дат')+
 shortcut('notice:tomorrow',2,'Завтра',numTasks(tomorrow.length))+
 (tip?shortcut('notice:late','bell','Просрочено',numTasks(tip)):'')+'</section></aside>'+
 weekSummary(agenda,t)+dayPanel(todo,done,minutes,percent,waiting)+
 '<div class="bar priorityTitle"><h2>'+(db.skin?wording('Фокус'):'Главные дела')+'</h2>'+(total?btn('page:6',done.length+' из '+total,'compactScore',status):'')+tool('new:task',wording('Добавить дело'),'add','pill',true)+'</div>'+
 (todo.length?todo.slice(0,Number(db.limit)||5).map(row).join(''):'<section class="emptyStart"><h3>'+(waiting.length?'Есть дела в ожидании':done.length?'Всё намеченное выполнено':'С чего начнём?')+'</h3><p class="sub">Добавьте одно дело или выберите сценарий на несколько дней.</p>'+btn('template','Выбрать сценарий','pill')+'</section>')+
 fold(todo.slice(Number(db.limit)||5),'Остальные дела')+fold(waiting,'Ожидают предыдущего шага')+
 (urgency.length?'<section class="todayDates"><h2>Сроки и события</h2>'+urgency.map(i=>miniItem(i)).join('')+'</section>':'')+
 fold(done,'Готово сегодня')
}
function shortcut(action,icon,label,detail){
 return '<button class="shortcut" data-act="'+action+'">'+symbol(icon,19)+'<span>'+label+'<small>'+detail+'</small></span>'+symbol('next',15)+'</button>'
}
function miniItem(x){
 return '<button type="button" class="miniItem" data-act="edit:'+x.id+'"><span>'+esc(x.title)+'<small>'+esc([kinds[x.kind],x.child,x.owner,x.day?shortDay(x.day):'',x.time,x.done?'Готово':''].filter(Boolean).join(' · '))+'</small></span>'+symbol('next',16)+'</button>'
}
function notice(k){
 const t=today(),items=sorted(db.items.filter(matchesPerson).filter(i=>!i.done&&i.day&&(k==='late'?actionable(i)&&i.day<t:k==='tomorrow'?(actionable(i)||i.kind==='kid')&&i.day===plus(t,1):i.day<=plus(t,3)&&(i.kind==='stock'||i.kind==='kid'&&i.day>=t))))
 dialog(({late:'Просрочено',tomorrow:'Завтра',soon:'Сроки продуктов и даты детей'})[k],items.map(miniItem).join('')||'<p>Записей пока нет.</p>')
}
function finder(){
 dialog('Поиск по ежедневнику','<input id="finder" aria-label="Что найти" type="search" placeholder="Дело, человек, продукт или цель…" maxlength="120"><p class="sub" id="found" role="status"></p><div id="hits"></div>')
 const input=$('#finder')
 input.oninput=()=>{
 const normal=s=>s.toLowerCase().replaceAll('ё','е')
 const bits=normal(input.value.trim()).split(/\s+/)
 const hit=s=>bits.every(b=>normal(s).includes(b))
 const results=sorted(db.items.filter(i=>hit([i.title,i.note,i.child,i.category,i.qty,i.owner,i.area?areas[i.area]:'',projectName(i.project),i.day,i.time].join(' '))))
 const goals=projects().filter(p=>hit(p.title+' '+p.note))
 const n=results.length+goals.length
 $('#found').textContent=n?'По всей семье · найдено '+n+(n>40?' · первые 40':''):'Ничего не найдено'
 $('#hits').innerHTML=goals.slice(0,40).map(p=>btn('goalsearch:'+p.id,'Цель · '+p.title,'miniItem')).join('')+results.slice(0,Math.max(0,40-goals.length)).map(miniItem).join('')
 }
 input.oninput();input.focus()
}
function trialStart(){
 if(db)return fail('Откройте текущий ежедневник')
 const t=today(),goal={id:uuid(),title:'Поездка на выходные',note:'Планируем маршрут вместе',day:plus(t,4)}
 const task=(title,offset,time,area,owner,minutes,extra={})=>({id:uuid(),kind:'task',title,day:plus(t,offset),time,area,owner,minutes,...extra})
 const completed=(title,n)=>task(title,n,'','home','Я',15,{done:true,completed:plus(t,n)})
 const route=task('Согласовать маршрут',0,'12:30','family','Алексей',20,{project:goal.id,priority:true})
 const tickets=task('Купить билеты',1,'10:00','family','Я',20,{after:route.id,project:goal.id})
 const meeting=task('Встреча с тренером',1,'15:40','family','Я',30,{kind:'event'})
 const lesson={id:uuid(),kind:'kid',title:'Занятие по плаванию',child:'Саша',category:'Кружки',day:plus(t,1),time:'15:30'}
 const groceries=['Йогурт','Яблоки','Хлеб','Сыр'].map(title=>({id:uuid(),kind:'buy',title}))
 trial=true
 db={theme:false,people:['Я','Алексей','Лена'],projects:[goal],items:[
 route,task('Забрать заказ',0,'16:15','home','Лена',15),task('Прогулка в парке',0,'18:00','self','Я',45,{kind:'event'}),
 tickets,
 meeting,
 task('Собрать вещи',3,'','family','',30,{project:goal.id}),
 task('Оплатить интернет',2,'','money','Я',10,{repeat:'month'}),
 task('Разобрать полку',0,'','home','Я',25),
 ...[-21,-14,-7].map(n=>({id:uuid(),title:'Овсяные хлопья',kind:'buy',done:true,completed:plus(t,n)})),
 completed('Проверить список покупок',0),completed('Отправить письмо',0),completed('Купить корм',-1),completed('Полить растения',-3),completed('Заменить лампу',-4),
 lesson,
 ...groceries,
 {id:uuid(),kind:'stock',title:'Молоко',day:plus(t,2),qty:'1 л'},
 {id:uuid(),kind:'stock',title:'Яйца',day:plus(t,7),qty:'6 шт.'}
 ]}
 initSandbox(route,tickets,lesson,meeting,groceries[0])
 render()
}
document.addEventListener('keydown',e=>{
 if(!db||busy||modal.open||e.altKey||e.target.matches('input,textarea,select,[contenteditable]'))return
 if((e.ctrlKey||e.metaKey)&&e.code==='KeyK'){e.preventDefault();finder()}
 else if(!e.ctrlKey&&!e.metaKey&&e.code==='KeyN'){e.preventDefault();capture()}
})
function nextDate(x,t){
 const last=x.day>t?x.day:t
 if(x.repeat==='work'){
 let d=plus(last,1)
 while([0,6].includes(date(d).getDay()))d=plus(d,1)
 return d
 }
 if(x.repeat==='month'||x.repeat==='year'){
 const from=date(last),origin=date(x.anchor||x.day)
 let y=from.getFullYear(),m=x.repeat==='year'?origin.getMonth():from.getMonth()
 for(let n=0;n<3;n++){
 const d=iso(new Date(y,m,Math.min(origin.getDate(),new Date(y,m+1,0).getDate())))
 if(d>last)return d
 if(x.repeat==='year')y++;else m++
 }
 }
 const step=x.repeat==='7'?7:1
 const days=Math.round((date(last)-date(x.day))/86400000)
 return plus(x.day,(Math.floor(days/step)+1)*step)
}
