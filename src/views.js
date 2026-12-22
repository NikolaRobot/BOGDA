let goalFilter='',areaFilter=''
const pages=['Сегодня','Дела','Календарь','Покупки','Дети','Ещё','Ритм','Цели','Подключения']
const icons=['M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0','M3 6l2 2 4-5M12 6h9M3 16l2 2 4-5M12 16h9','M4 5h16v16H4zM8 3v4m8-4v4M4 10h16','M3 7h18l-2 14H5zM8 9V6a4 4 0 0 1 8 0v3','M3 21v-2a9 7 0 0 1 18 0v2M16 6a4 4 0 1 1-8 0 4 4 0 1 1 8 0']
const kinds={task:'Задача',event:'Событие',buy:'Купить',stock:'В запасе',kid:'Запись о ребёнке'}
const btn=(a,t,c='',tip='')=>'<button type="button" class="'+c+'" data-act="'+esc(a)+'" title="'+esc(tip||t)+'">'+esc(t)+'</button>'
const field=(name,label,val='',type='text',req=false)=>'<label>'+label+'<input name="'+name+'" type="'+type+'" value="'+esc(val)+'" maxlength="300" '+(req?'required':'')+'></label>'
const select=(name,label,opts,v)=>'<label>'+label+'<select name="'+name+'">'+Object.entries(opts).map(([k,t])=>'<option value="'+esc(k)+'" '+(k===v?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select></label>'
const choices=a=>Object.fromEntries(a.map(x=>[x,x]))
const sorted=a=>a.slice().sort((x,y)=>Number(!!x.done)-Number(!!y.done)||((x.day||'9999')+(x.time||'24')).localeCompare((y.day||'9999')+(y.time||'24')))
function row(x){return itemRow(x)}
const list=(a,empty='Здесь пока пусто')=>a.length?sorted(a).map(row).join(''):'<section class="sub">'+empty+'</section>'
const fold=(a,t)=>a.length?'<details><summary>'+t+' · '+a.length+'</summary>'+list(a)+'</details>':''
const head=(t,a,l)=>'<div class="bar"><h2>'+t+'</h2>'+btn(a,l,'pill')+'</div>'
function calendar(a){
 const d=date(day);d.setDate(1)
 let cells='<div class="bar">'+btn('month:-1','‹','flat','Предыдущий месяц')+'<strong>'+fmt(day,{month:'long',year:'numeric'})+'</strong>'+btn('month:1','›','flat','Следующий месяц')+'</div><div class="grid">'+['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(s=>'<small>'+s+'</small>').join('')+'<i></i>'.repeat((d.getDay()+6)%7)
 const m=d.getMonth()
 while(d.getMonth()===m){
 const s=iso(d);cells+=btn('day:'+s,d.getDate(),(day===s?'primary':s===today()?'pill':'flat')+(a.some(x=>x.day===s)?' dot':''),fmt(s));d.setDate(d.getDate()+1)
 }
 return '<section>'+cells+'</div></section>'+btn('day:'+today(),'Сегодня','pill')+head(fmt(day),'new:event','+ Событие')+list(a.filter(x=>x.day===day),'День свободен')
}
function render(){
 sendSchedule()
 document.body.classList.remove('login');activeAt=Date.now();nav.style.display='flex';nav.hidden=false
 document.documentElement.classList.toggle('dark',!!db.theme)
 document.documentElement.classList.toggle('large',!!db.large)
 document.documentElement.dataset.style=db.skin||''
 navigation()
 main.className=view===0?'todayGrid':'page'+view
 $('#demoBar').hidden=!trial
 const t=today(),a=db.items.filter(x=>!person||!x.owner||x.owner===person)
 const agenda=a.filter(x=>['task','event'].includes(x.kind)||x.kind==='kid'&&x.day)
 const todo=agenda.filter(x=>!x.done&&x.day<=t&&x.kind!=='kid'&&!blocked(x)).sort(focusOrder)
 const buy=a.filter(x=>x.kind==='buy'),stock=a.filter(x=>x.kind==='stock'),kids=a.filter(x=>x.kind==='kid')
 const soon=sorted([...stock,...kids].filter(x=>x.day&&x.day<=plus(t,3)&&(x.kind==='stock'||x.day>=t)))
 let h=(view===0?'<h1 class="homeTitle">':'<h1>')+pages[view]+'</h1>'
 if((view<5||view===6)&&db.people.length>1)h+='<div class="wrap peopleFilter">'+['',...db.people].map((p,i)=>btn('person:'+i,p||'Все',p===person?'primary':'pill')).join('')+'</div>'
 switch(view){
 case 0:h+=highlights(a,t,todo,buy,soon,agenda);break
 case 1:{const tasks=agenda.filter(x=>x.kind!=='kid'&&(!goalFilter||x.project===goalFilter))
 h+=(goalFilter?'<div class="bar"><strong>'+esc(projectName(goalFilter))+'</strong>'+btn('goalclear','Все дела','pill')+'</div>':'')+
 head('Дела и встречи',goalFilter?'goalstep:'+goalFilter:'new:task','+ Задача')+btn('handoff:task','Для семьи','pill')+btn('page:7','Цели и сценарии','pill')+select('areaFilter','Сфера жизни',Object.assign({'all':'Все сферы'},Object.fromEntries(Object.entries(areas).filter(([key])=>key))),areaFilter||'all')+'<input aria-label="Поиск" id="search" type="search" placeholder="Найти по названию, заметке или имени" value="'+esc(query)+'"><div id="results"></div>'
 main.innerHTML=h
 function results(){const f=tasks.filter(x=>(!areaFilter||areaFilter==='all'||(x.area||'')===areaFilter)&&[x.title,x.owner,x.note,x.cluster,zoneName(x),projectName(x.project)].join(' ').toLowerCase().includes(query.toLowerCase()));$('#results').innerHTML=list(f.filter(x=>!x.done&&!blocked(x)),'Нет готовых дел')+fold(f.filter(blocked),'Ожидают предыдущий шаг')+fold(f.filter(x=>x.done),'Завершено')}
 $('[name=areaFilter]').onchange=e=>{areaFilter=e.target.value||'all';results()};$('#search').oninput=e=>{query=e.target.value;results()};results();return}
 case 2:h+=planView([...agenda,...stock]);break
 case 3:h+=head('Список','new:buy','+ Купить')+'<form id="groceries" class="row"><input maxlength="200" required aria-label="Новый продукт" placeholder="Добавить продукт…" autocomplete="off"><button class="primary">Добавить</button></form><div class="wrap">'+btn('batch','Добавить списком','pill')+btn('handoff:buy','Для семьи','pill')+btn('share:shopping','Поделиться')+'</div>'+list(buy.filter(x=>!x.done),'Список покупок пуст')+fold(buy.filter(x=>x.done),'Куплено')+head('Запасы','new:stock','+ Продукт')+'<p class="sub">Нажмите на купленное, чтобы перенести в запасы. Минус убирает использованный продукт.</p>'+list(stock)+recipes(stock);break
 case 4:h+=head('По детям','new:kid','+ Запись')
 if(!kids.length)h+='<section>Сохраните расписание, размеры или идею подарка. Записи с датой попадут в календарь.</section>'
 for(const child of new Set(kids.map(x=>x.child)))h+='<h2>'+esc(child)+'</h2>'+list(kids.filter(x=>x.child===child));break
 case 6:h+=insights();break
 case 7:h+=goalPage();break
 case 8:h+=connections();break
 case 5:h+=extraMenu()+(document.querySelector('link[rel="manifest"]')?btn('install','Установка и работа без сети','pill'):'')+desktopSettings()+'<section><h3>Семья</h3><p class="sub">Имена для распределения дел. Фильтр показывает личные и общие записи. Это один общий ежедневник без разграничения доступа.</p>'+db.people.map((p,i)=>'<div class="bar"><span class="grow">'+esc(p)+'</span>'+btn('remove:'+i,'Убрать','flat')+'</div>').join('')+btn('member','+ Участник','pill')+'</section><section><h3>Настройки и данные</h3><div class="wrap">'+btn('theme',db.theme?'Светлая тема':'Тёмная тема')+btn('large',db.large?'Обычный текст':'Крупный текст')+btn('page:6','Обзор недели')+btn('ics','Календарь .ics')+btn('export','Сохранить копию','primary')+btn('restore','Открыть копию из файла')+btn('cloud','Supabase')+btn('password','Сменить пароль')+btn('wipe','Удалить с устройства','warn')+'</div><p class="sub">Копия защищена паролем. Автоблокировка через 10 минут бездействия. Файл календаря открыт. Уведомления видны только при открытом ежедневнике.</p></section>';break
 }
 main.innerHTML=h
 if(view===3)$('#groceries').onsubmit=e=>{
 e.preventDefault();const title=e.target.querySelector('input').value.trim()
 guard(async()=>{
 if(!title)fail('Введите название')
 if(buy.some(i=>!i.done&&(i.owner||'')===person&&i.title.trim().toLowerCase()===title.toLowerCase()))fail('Уже в списке')
 await change([...db.items,{kind:'buy',id:uuid(),title,owner:person}],'Продукт добавлен')
 $('#groceries input').focus()
 })
 }
}
function recipes(stock){
 const s=stock.filter(x=>!x.day||x.day>=today()).map(x=>x.title.toLowerCase()).join(' ')
 const r=[['яй','молок','Омлет','Смешайте яйца с молоком и приготовьте на сковороде.'],['карто','лук','Картофель с луком','Нарежьте овощи, добавьте масло и запеките до готовности.'],['томат','огур','Летний салат','Нарежьте овощи, добавьте зелень и заправку.'],['рис','морков','Рис с морковью','Обжарьте тёртую морковь и добавьте к отварному рису.'],['овся','яблок','Каша с яблоком','Добавьте кубики яблока в овсяную кашу.']]
 return r.filter(([a,b])=>s.includes(a)&&s.includes(b)).map(([, ,title,recipe])=>'<section><small>Из запасов</small><strong>'+title+'</strong><p>'+recipe+'</p></section>').join('')
}
