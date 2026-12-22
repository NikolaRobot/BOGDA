// These are labels in one private diary. They never grant server access.
const householdRoles=['Взрослый','Ребёнок','Родитель','Бабушка','Дедушка','Опекун','Друг семьи','Другое']
const personalSort={date:'По сроку',priority:'Сначала важные',length:'Сначала короткие',name:'По алфавиту',added:'Сначала новые'}
const profiles=()=>db.profiles||[]
const profileOf=n=>profiles().find(p=>p.name===n)
function validProfiles(d){
 if(d.taskOrder!==undefined&&!Object.hasOwn(personalSort,d.taskOrder))return false
 if(d.profiles===undefined)return true
 return Array.isArray(d.profiles)&&d.profiles.every(p=>p&&d.people.includes(p.name)&&householdRoles.includes(p.role)&&
  (!p.born||dateOK(p.born))&&Object.values(p).every(v=>typeof v==='string'&&v.length<=300))&&
  new Set(d.profiles.map(p=>p.name)).size===d.profiles.length
}
function member(delegate,old='',role='Взрослый'){
 const p=profileOf(old)||{name:old,role}
 const details=[['school','Сад, школа или формат обучения'],['grade','Класс или группа'],['clubs','Кружки и секции'],['pickup','Кто встречает'],['clothes','Размер одежды'],['shoes','Размер обуви']]
 const glyphs=['🙂','🧸','🦊','🐼','🐯','🐣','🦄','🐈','⚽','🎨','🎵','🚲']
 dialog(old?'Профиль · '+old:role==='Ребёнок'?'Профиль ребёнка':'Новый участник',
 '<p class="sub">Личный ежедневник. Достаточно псевдонима. Вход в общую доску создаётся отдельно.</p>'+
 field('name','Имя или роль',p.name,'text',true)+
 '<div class="profileIcons" role="group" aria-label="Выбрать значок">'+glyphs.map(g=>'<button type="button" aria-label="Значок '+g+'" aria-pressed="'+(g===(p.icon||glyphs[0]))+'">'+g+'</button>').join('')+'</div>'+
 select('role','Кто в семье',choices(householdRoles),p.role)+
 field('born','Дата рождения по желанию',p.born,'date')+
 '<fieldset class="childDetails"><legend>Учёба и повседневные дела</legend>'+details.map(([k,t])=>field(k,t,p[k])).join('')+'</fieldset>'+
 field('likes','Увлечения и идеи подарков',p.likes)+field('duties','Обычные обязанности',p.duties)+field('schedule','Когда удобно заниматься делами',p.schedule),
 old?'Сохранить':'Добавить',async v=>{
  const n=v.name.trim()
  if(!n||n.length>40||db.people.some(q=>q!==old&&quickNorm(q)===quickNorm(n))||quickNorm(n)==='все')fail('Укажите уникальное имя до 40 символов')
  if(v.born&&(!dateOK(v.born)||v.born>today()))fail('Проверьте дату рождения')
  const updated={...v,name:n,icon:modal.querySelector('.profileIcons [aria-pressed=true]')?.textContent||'🙂'}
  if(v.role!=='Ребёнок')for(const [k] of details)delete updated[k]
  if(old&&old!==n&&db.items.some(x=>x.kind==='kid'&&x.child===n)&&!confirm('Уже есть записи о ребёнке с таким именем. Объединить их?'))return
  if(old&&p.role==='Ребёнок'&&v.role!=='Ребёнок'&&details.some(([k])=>p[k])&&!confirm('Убрать поля учёбы и размеров из профиля? Записи в календаре останутся.'))return
  const items=old&&old!==n?db.items.map(x=>({...x,...(x.owner===old?{owner:n}:{}),...(x.child===old?{child:n}:{}),...(x.birthdayFor===old?{birthdayFor:n,title:x.title==='🎂 День рождения · '+old?'🎂 День рождения · '+n:x.title}:{})})):db.items
  await commit({...db,items,people:old?db.people.map(x=>x===old?n:x):[...db.people,n],profiles:[...profiles().filter(x=>x.name!==old),updated]})
  if(delegate)edit('task',{owner:n},true)
  else toast('Профиль сохранён')
 })
 const form=modal.querySelector('form'),f=form.elements
 f.namedItem('name').maxLength=40;f.born.max=today()
 const kids=modal.querySelector('.childDetails')
 function sync(){kids.hidden=kids.disabled=f.role.value!=='Ребёнок'}
 f.role.onchange=sync;sync()
 form.oninput=()=>form.dataset.changed='yes'
 const icons=modal.querySelectorAll('.profileIcons button')
 for(const b of icons)b.onclick=()=>{for(const q of icons)q.setAttribute('aria-pressed',String(q===b));form.dataset.changed='yes'}
}
function childrenOverview(){
 const kids=profiles().filter(x=>x.role==='Ребёнок')
 return btn('childProfile','+ Профиль ребёнка','pill')+'<div class="kidDeck">'+kids.map(p=>{
  const i=db.people.indexOf(p.name)
  const birth=p.born?fmt(p.born):''
  const info=[birth,p.school,p.grade,p.clubs,p.pickup?'Встречает '+p.pickup:''].filter(Boolean)
  return '<section><h3>'+esc(p.icon)+' '+esc(p.name)+'</h3><p class="sub">'+esc(info.join(' · '))+'</p><div class="wrap">'+btn('childEntry:'+i,'+ Запись','primary')+btn('profile:'+i,'Профиль','pill')+(p.born?btn('childBirthday:'+i,'🎂 В календарь','pill'):'')+'</div></section>'
 }).join('')+'</div>'
}
function birthday(n){
 const p=profileOf(n)
 if(!p?.born)return
 const title='🎂 День рождения · '+n
 const previous=db.items.find(x=>(x.birthdayFor===n||x.title===title)&&!x.done&&x.kind==='event')
 if(previous)return edit('event',previous)
 let d=today().slice(0,4)+p.born.slice(4)
 if(d<today())d=String(Number(d.slice(0,4))+1)+p.born.slice(4)
 if(!dateOK(d)){d=d.slice(0,4)+'-02-28';toast('В этом году нет 29 февраля. Проверьте дату.')}
 edit('event',{title,day:d,repeat:'year',area:'family',birthdayFor:n})
}
const kidTopics=['Школа','Кружки','Сад','Домашнее задание','Поездки','Визит','Прививки','Размеры','День рождения','Подарки','Документы','Увлечения','Друзья','Каникулы','Спорт','Другое']
function childFields(x){
 const people=profiles().filter(p=>p.role==='Ребёнок')
 const name=x.child??(people.length===1?people[0].name:'')
 return field('child','Имя или псевдоним',name,'text',true)+select('category','Раздел',choices(kidTopics),x.category)
}
function childSuggestions(){
 const f=modal.querySelector('form').elements
 const children=[...new Set([...profiles().filter(p=>p.role==='Ребёнок').map(p=>p.name),...db.items.filter(x=>x.kind==='kid'&&x.child).map(x=>x.child)])]
 if(children.length)shortcuts(f.child,children.map(n=>[n,()=>{f.child.value=n;f.child.dispatchEvent(new Event('input',{bubbles:true}))}]))
 const hints=shortcuts(f.title,[])
 function update(){
  const p=profileOf(f.child.value)
  const presets={'Школа':['Родительское собрание','Подготовить форму',p?.school],'Кружки':[p?.clubs,'Собрать сумку','Оплатить секцию'],'Размеры':[p?.shoes&&'Обувь · '+p.shoes,p?.clothes&&'Одежда · '+p.clothes,'Обновить размеры'],'Подарки':[p?.likes,'Выбрать подарок'],'Поездки':['Собрать рюкзак','Купить билеты'],'Спорт':['Тренировка','Соревнования']}
  hints.replaceChildren()
  for(const title of (presets[f.category.value]||[f.category.value]).filter(Boolean)){
   const b=document.createElement('button');b.type='button';b.className='pill';b.textContent=title
   b.onclick=()=>insertAt(f.title,title)
   hints.append(b)
  }
 }
 f.child.addEventListener('input',update);f.category.addEventListener('change',update);update()
}
function preferences(){
 const flag={'0':'Нет','1':'Да'}
 dialog('Настройки',select('skin','Оформление',{'':'Классический вид',...skinNames},db.skin||'')+
 select('dark','Тёмная тема',flag,db.theme?'1':'0')+select('big','Крупный текст',flag,db.large?'1':'0')+
 select('limit','Фокус на день',{'1':'Одно дело','3':'Три дела','5':'Пять дел'},db.limit||'5')+
 select('capacity','Плановое время на день',{'0':'Без ограничения','30':'30 минут','60':'1 час','120':'2 часа','240':'4 часа','480':'8 часов'},db.capacity||'0')+
 select('taskOrder','Порядок дел по умолчанию',personalSort,db.taskOrder||'date')+
 '<p class="sub">Эти настройки относятся к текущему ежедневнику. Участники, резервные копии и пароль доступны в разделе «Ещё».</p>','Применить',async v=>{
  const {dark,big,...prefs}=v
  await commit({...db,...prefs,theme:dark==='1',large:big==='1'})
  toast('Настройки сохранены')
 })
}
let taskState='',sortChoice=''
function taskSearch(){
 return '<div class="queryTools">'+select('areaFilter','Сфера жизни',Object.assign({all:'Все сферы'},Object.fromEntries(Object.entries(areas).filter(([key])=>key))),areaFilter||'all')+
 select('stateFilter','Показать',{'':'Все дела',today:'Сегодня',late:'Просрочены',high:'Важные',free:'Без исполнителя',waiting:'Ждут шага',done:'Завершены'},taskState)+
 select('orderBy','Сортировка',personalSort,sortChoice||db.taskOrder||'date')+'</div>'+
 '<input aria-label="Поиск" id="search" type="search" placeholder="Название, заметка или имя" value="'+esc(query)+'"><div class="bar"><small id="matchCount" role="status"></small>'+btn('resetTasks','Сбросить','flat')+'</div><div id="results"></div>'
}
function bindSearch(tasks){
 function results(){
  const t=today()
  const predicate={today:x=>x.day===t&&!x.done,late:x=>x.day<t&&!x.done,high:x=>x.priority&&!x.done,free:x=>!x.owner&&!x.done,waiting:blocked,done:x=>x.done}[taskState]
  let f=tasks.filter(x=>(!predicate||predicate(x))&&(!areaFilter||areaFilter==='all'||(x.area||'')===areaFilter)&&quickNorm([x.title,x.owner,x.note,x.cluster,zoneName(x),projectName(x.project)].join(' ')).includes(quickNorm(query)))
  const order=sortChoice||db.taskOrder||'date'
  if(order==='added')f.reverse()
  else if(order==='date')f=sorted(f)
  else f.sort({priority:focusOrder,name:(a,b)=>a.title.localeCompare(b.title,'ru'),length:(a,b)=>(mins(a)||Infinity)-(mins(b)||Infinity)}[order])
  const group=(rows,title)=>rows.length?'<details><summary>'+title+' · '+rows.length+'</summary>'+rows.map(row).join('')+'</details>':''
  $('#matchCount').textContent='Найдено · '+f.length
  $('#results').innerHTML=!f.length?'<section>Совпадений нет. Измените фильтры или запрос.</section>':taskState?f.map(row).join(''):
   f.filter(x=>!x.done&&!blocked(x)).map(row).join('')+group(f.filter(blocked),'Ожидают предыдущий шаг')+group(f.filter(x=>x.done),'Завершено')
 }
 $('[name=areaFilter]').onchange=e=>{areaFilter=e.target.value;results()}
 $('[name=stateFilter]').onchange=e=>{taskState=e.target.value;results()}
 $('[name=orderBy]').onchange=e=>{sortChoice=e.target.value;results()}
 $('#search').oninput=e=>{query=e.target.value;results()}
 results()
}
