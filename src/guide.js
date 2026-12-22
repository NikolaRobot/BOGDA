// Session-only exercises. Stable IDs survive edits, renames and undo.
let sandbox
function initSandbox(route,tickets,lesson,meeting,food){
 sandbox={route:route.id,tickets:tickets.id,lesson:lesson.id,meeting:meeting.id,food:food.id,preview:false}
}

function lessons(){
 const byKey=k=>db.items.find(x=>x.id===sandbox[k])
 const route=byKey('route'),tickets=byKey('tickets'),lesson=byKey('lesson'),meeting=byKey('meeting'),food=byKey('food')
 const linked=route&&tickets&&tickets.after===route.id
 const unlocked=linked&&route.done&&!blocked(tickets)
 const clear=meeting?.time&&lesson?.time&&lesson.day&&
   !db.items.some(i=>i.id!==meeting.id&&!i.done&&(actionable(i)||i.kind==='kid')&&overlaps(i,meeting))
 const groceries=food?.kind==='stock'
 const ready=db.items.some(x=>x.kind==='buy'&&!x.done)
 const reset={hint:'Пример изменён. Верните начальные записи, чтобы повторить задание.',action:'guideReset',label:'Восстановить пример'}
 return [
  {title:'Связать дела',done:!!unlocked,
   ...(!linked?reset:unlocked?
   {hint:'Теперь доступен шаг «'+tickets.title+'». Посмотрите всю цепочку в плане.',action:'page:1',label:'К делам'}:
   {hint:'Завершите «'+route.title+'», чтобы открыть следующий шаг «'+tickets.title+'».',action:'toggle:'+route.id,label:'Завершить первый шаг'})},
  {title:'Развести встречи',done:!!clear,
   ...(!lesson?.day||!lesson.time||!meeting||(meeting.done&&!clear)?reset:clear?
   {hint:'Время «'+meeting.title+'» свободно от пересечений. Проверьте другие дни.',action:'auditWeek',label:'Проверить неделю'}:
   {hint:'Измените время «'+meeting.title+'». Учитывайте «'+lesson.title+'» в '+lesson.time+'. Сохраните подходящий вариант.',action:'guideTime',label:'Подобрать время'})},
  {title:'Пополнить запасы',done:groceries,
   ...(!food?reset:groceries?
   {hint:'«'+food.title+'» теперь в запасах. Проверьте продукты и идеи для блюда.',action:'page:3',label:'Проверить запасы'}:
   {hint:food.done?'Откройте «'+food.title+'», укажите количество и сохраните.':'Отметьте «'+food.title+'» купленным. Затем вернитесь сюда, чтобы перенести продукт в запасы.',
    action:(food.done?'move:':'toggle:')+food.id,label:food.done?'Перенести в запасы':'Отметить покупку'})},
  {title:'Подготовить список для семьи',done:sandbox.preview,
   hint:sandbox.preview?'Вы проверили текст. Семья ничего не получила.':ready?'Выберите продукты и подготовьте текст. Названия и количество попадут в черновик, личные заметки останутся здесь.':'Сначала добавьте ещё один продукт в покупки.',
   action:ready?'guidePreview':'new:buy',label:ready?'Выбрать покупки':'Добавить продукт'}
 ]
}
function drawSandbox(){
 const bar=$('#demoBar')
 bar.hidden=!trial
 if(!trial)return
 const steps=lessons(),n=steps.filter(s=>s.done).length
 bar.innerHTML='<span>Демо · без сохранения</span>'+btn('guide','Песочница · '+n+' из '+steps.length,'primary')+btn('lock','Выйти')
}

function sandboxGuide(){
 const steps=lessons(),next=steps.findIndex(s=>!s.done),n=steps.filter(s=>s.done).length
 dialog('Песочница','<p>Уровни можно пройти в любом порядке. После действия снова откройте «Песочницу». При выходе учебные записи исчезнут.</p>'+
  '<strong>'+(next<0?'Всё получилось!':'Пройдено · '+n+' из '+steps.length)+'</strong>'+
  '<progress aria-label="Пройдено уровней" value="'+n+'" max="'+steps.length+'"></progress>'+
  (next<0?'<p>В личный ежедневник примеры не переносятся.</p>'+btn('lock',saved?'Ко входу':'Создать свой ежедневник','primary'):'')+
  steps.map((s,i)=>'<details class="lesson" '+(i===next?'open':'')+'><summary>'+(s.done?'✓ ':'')+'Уровень '+(i+1)+' · '+s.title+'</summary><p>'+esc(s.hint)+'</p>'+btn(s.action,s.label,s.done?'pill':'primary')+'</details>').join('')+
  btn('guideReset','Начать заново','flat'))
}

function suggestMeeting(){
 const x=db.items.find(i=>i.id===sandbox.meeting)
 const proposal={...x}
 // Offer a real free slot, requiring the ordinary editor's explicit Save.
 for(let m=Math.ceil((spanOf(x)?.[0]??480)/15)*15;m+(mins(x)||30)<=22*60;m+=15){
  const test={...x,time:pad(Math.floor(m/60))+':'+pad(m%60)}
  if(!db.items.some(i=>i.id!==x.id&&!i.done&&(actionable(i)||i.kind==='kid')&&overlaps(i,test))){
   proposal.time=test.time
   break
  }
 }
 edit('event',proposal)
 const note=proposal.time!==x.time?'Предлагаю '+proposal.time+'. Пересечений по записям нет. Проверьте время и сохраните.':'До 22 часов свободный интервал не найден. Выберите другой день или время.'
 modal.querySelector('form').insertAdjacentHTML('afterbegin','<p class="sub">'+note+'</p>')
}

function restartSandbox(){
 if(!confirm('Сбросить все изменения в песочнице и вернуть начальные примеры?'))return
 modal.close()
 clearTimeout(timer);$('#toast').hidden=true;undo=null
 view=0;day=today();person=query=areaFilter=goalFilter=weekBase=''
 calendarMode='month'
 db=null
 trialStart()
 scrollTo(0,0)
 sandboxGuide()
}

// Direct routes to actions based on the current filter, without storing a score.
function personalGuide(){
 const a=db.items.filter(i=>!i.done&&matchesPerson(i)),t=today()
 const first=a.find(i=>blocked(i)),due=a.filter(i=>actionable(i)&&i.day<=t&&!blocked(i))
 const ideas=[]
 function add(title,text,action,label){
  ideas.push('<section><h3>'+title+'</h3><p>'+esc(text)+'</p>'+btn(action,label,'pill')+'</section>')
 }
 if(weekClashes(a,t,1).length)add('Встречи совпадают','Сверьте календарь на ближайшую неделю, включая занятия детей.','auditWeek','Проверить неделю')
 if(first){
  const parent=dependency(first)
  add('Следующий шаг ждёт','Чтобы приступить к делу «'+first.title+'», сначала нужно завершить «'+parent.title+'».','edit:'+parent.id,'Открыть предыдущий шаг')
 }
 if(due.length>5||db.capacity>0&&due.reduce((n,x)=>n+mins(x),0)>db.capacity)add('Плотный день','Посмотрите, какие дела можно перенести. Все изменения требуют подтверждения.','relief','Разгрузить день')
 if(a.some(i=>i.kind==='stock'&&i.day&&i.day<=plus(t,3)))add('Проверьте сроки','Есть продукты с близким или прошедшим сроком годности. Проверьте их перед составлением списка.','page:3','Посмотреть запасы')
 if(a.some(i=>i.kind==='buy'))add('Покупки для семьи','Выберите только те продукты, которые хотите поручить близким.','handoff:buy','Собрать список')
 if(!ideas.length)add('План на неделю','Вставьте расписание из сообщения. Проверьте каждую дату перед добавлением.','school','Разобрать сообщение')
 add('Повторяющиеся заботы','Соберите утро, вечер или подготовку к смене из нескольких шагов.','ritual','Настроить ритуал')
 dialog('Подсказки','<p class="sub">План · '+esc(person||'Вся семья')+'</p>'+ideas.join('')+'<p class="sub">Чтобы потренироваться на примере, заблокируйте ежедневник и выберите «Песочница» на экране входа.</p>')
}
