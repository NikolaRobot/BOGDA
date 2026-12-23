function discardAllowed(){
 return !modal.querySelector('form[data-changed]')||confirm('Закрыть без сохранения изменений?')
}
modal.addEventListener('cancel',e=>{if(!discardAllowed())e.preventDefault()})
function dialog(title,body,submit,fn){

 modal.setAttribute('aria-label',title);modal.innerHTML='<div class="bar"><h2>'+esc(title)+'</h2>'+btn('close','×','flat','Закрыть')+'</div><form>'+body+'<p class="warn" role="alert" id="err"></p>'+(submit?'<button class="primary">'+esc(submit)+'</button>':'')+'</form>'
 modal.querySelector('form').onsubmit=e=>{e.preventDefault();if(fn)guard(()=>fn(Object.fromEntries(new FormData(e.target))))}
 if(submit&&modal.querySelector('[name=title],#phrase,#messageDraft,[name=items],.preview')){
 const form=modal.querySelector('form')
 form.oninput=()=>form.dataset.changed='yes'
 if(form.querySelector('.preview'))form.dataset.changed='yes'
 }
 if(!modal.open)modal.showModal()
 modal.scrollTop=0
 const first=modal.querySelector('input:not([type=checkbox]),textarea')
 if(first&&!narrow.matches)first.focus({preventScroll:true})
}
function edit(kind,x={},delegate=false){
 const food=['buy','stock'].includes(kind),kid=kind==='kid',people=Object.assign(Object.create(null),{'':'Все'},choices(db.people))
 const html=(kid?childFields(x):'')+
 field('title',food?'Продукт':'Название',x.title,'text',true)+(food?field('qty','Количество',x.qty):'')+
 (kind==='buy'?'':field('day',food?'Годен до':'Дата',x.day??(food||kid?'':kind==='event'?day:today()),'date',!food&&!kid))+
 (food?'':'<div class="row">'+field('time','Время',x.time,'time')+(kid?'':select('repeat','Повтор',{'0':'Нет','1':'Каждый день','7':'Раз в неделю','work':'По будням','month':'Раз в месяц','year':'Раз в год'},x.repeat))+'</div>')+
 (taskKinds.includes(kind)?select('level','Приоритет',{'normal':'Обычный','high':'Важно'},x.priority?'high':'normal'):'')+
 (taskKinds.includes(kind)?taskFields(x):'')+select('owner',wording('Кто делает'),people,x.owner??person)+(delegate?'<small>Назначение внутри ежедневника. Сообщения не отправляются.</small>':'')+
 '<label>Заметка<textarea name="note" maxlength="1500">'+esc(x.note)+'</textarea></label>'+
 (x.id?'<div class="wrap">'+btn('delete:'+x.id,'Удалить','warn')+(taskKinds.includes(kind)&&!x.done&&x.day<=today()?btn('later:'+x.id,db.skin?wording('Перенести')+' · завтра':'На завтра','pill'):'')+(food?btn('move:'+x.id,kind==='buy'?'В запасы':'В покупки','pill'):'')+'</div>':'')
 dialog(delegate?wording('Делегировать'):kind==='task'&&db.skin?wording('Карточка дела'):kinds[kind],html,'Сохранить',v=>{
 v.title=v.title.trim();if(!v.title||kid&&!v.child.trim())fail('Заполните название и имя')
 if(delegate&&!v.owner)fail('Выберите участника семьи')
 if(v.time&&!v.day)fail('Укажите дату для напоминания')
 if(v.day&&!dateOK(v.day))fail('Проверьте дату')
 const item={...x,...v,kind,id:x.id||uuid(),priority:v.level==='high'}
 if(item.day!==x.day||item.repeat!==x.repeat)delete item.anchor
 delete item.level;if(item.previous)item.edited=true
 if(actionable(item))item.minutes=Number(v.minutes||0)
 const next=x.id?db.items.map(i=>i.id===x.id?item:i):[...db.items,item]
 if(!canChain(next))fail('Нельзя связывать дело с самим собой или создавать замкнутую цепочку.')
 
 if(!food&&item.time&&db.items.some(i=>i.id!==item.id&&!i.done&&(actionable(i)||i.kind==='kid')&&overlaps(i,item))&&!confirm('В это время есть пересечение с другой записью. Всё равно сохранить?'))return
 if(person&&item.owner!==person)person=''
 return change(next,'Сохранено')
 })
 smartEdit()
 if(kid)childSuggestions()
}
function parse(text,base=today()){
 let s=text.trim(),day=base,time=''
 const d=s.match(/(?:^|\s)(послезавтра|завтра|сегодня)(?=\s|,|$)/i)
 if(d){day=plus(day,({завтра:1,послезавтра:2})[d[1].toLowerCase()]||0);s=s.replace(d[0],' ')}
 const inDays=!d&&s.match(/(?:^|\s)через\s+(\d{1,3})\s+(?:день|дня|дней)(?=\s|,|$)/i)
 const exact=!d&&!inDays&&s.match(/(?:^|\s)(?:на\s+)?(\d{1,2})\.(\d{1,2})(?:\.(\d{4}))?(?=\s|,|$)/)
 if(inDays){day=plus(base,Number(inDays[1]));s=s.replace(inDays[0],' ')}
 if(exact){
 const suffix='-'+pad(exact[2])+'-'+pad(exact[1])
 let y=Number(exact[3]||base.slice(0,4))
 if(!exact[3])while(y<=Number(base.slice(0,4))+8&&(!dateOK(y+suffix)||y+suffix<base))y++
 day=y+suffix
 if(!dateOK(day))fail('Проверьте дату '+exact[0].trim())
 s=s.replace(exact[0],' ')
 }
 if(!d&&!inDays&&!exact){
 const week=s.match(/(?:^|\s)(?:в[о]?\s+)?(понедельник|вторник|среду|четверг|пятницу|субботу|воскресенье)(?=\s|,|$)/i)
 if(week){const to=['воскресенье','понедельник','вторник','среду','четверг','пятницу','субботу'].indexOf(week[1].toLowerCase());day=plus(base,(to-date(base).getDay()+7)%7||7);s=s.replace(week[0],' ')}
 }
 const t=s.match(/(?:^|\s)(?:в\s+)?([01]?\d|2[0-3]):([0-5]\d)(?=\s|,|$)/i)
 if(t){time=pad(t[1])+':'+t[2];s=s.replace(t[0],' ')}
 if(!t){
 const hour=s.match(/(?:^|\s)в\s+([01]?\d|2[0-3])(?:\s+(утра|вечера|дня|ночи))?(?=\s|,|$)/i)
 if(hour){
 let h=Number(hour[1]),part=hour[2]?.toLowerCase()
 if(part&&(h<1||h>12))fail('Уточните время в формате 18:00')
 if(part)h=h%12+(['вечера','дня'].includes(part)?12:0)
 time=pad(h)+':00';s=s.replace(hour[0],' ')
 }
 }
 return s.split(/;|\n|\s+и\s+(?=(?:купить|записать|забрать|сделать|позвонить|оплатить|заказать|сходить|проверить|отвезти|заплатить)\s)/i).map(s=>s.replace(/^[\s,]+|[\s,.]+$/g,'')).filter(Boolean).map(title=>({kind:'task',title,day,time,owner:person,id:uuid()}))
}
function toggle(items,x,t=today()){
 if(!x.done&&x.after&&items.some(i=>i.id===x.after&&!i.done))fail('Сначала завершите предыдущий шаг.')
 
 let a=items.map(i=>i.id===x.id?{...i,done:!i.done,completed:i.done?'':t}:i)
 if(x.done)return a.filter(i=>i.previous!==x.id||i.done||i.edited||!i.generated||items.some(q=>q.after===i.id))
 
 if(actionable(x))applyPurchase(a,x)
 if(repeatLabel[x.repeat]&&!a.some(i=>i.previous===x.id&&i.kind===x.kind)){
 const next=nextDate(x,t)
 a.push({...x,boardCard:undefined,boardActor:undefined,stage:'plan',anchor:x.anchor||x.day,id:uuid(),previous:x.id,after:'',generated:true,edited:false,day:next,done:false,completed:''})
 }
 return a
}
function ics(){
 const clean=s=>s.replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/[,;]/g,c=>'\\'+c)
 const stamp=new Date().toISOString().replace(/[-:]/g,'').split('.')[0]+'Z'
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Family20//RU']
 for(const x of db.items.filter(i=>i.day&&!i.done&&i.kind!=='stock'&&(!person||!i.owner||i.owner===person))){
 lines.push('BEGIN:VEVENT','UID:'+x.id+'@family.local','DTSTAMP:'+stamp,'DTSTART'+(x.time?':':';VALUE=DATE:')+x.day.replaceAll('-','')+(x.time?'T'+x.time.replace(':','')+'00':''),'SUMMARY:'+clean(x.title))
 if(repeatLabel[x.repeat])lines.push('RRULE:FREQ='+({'1':'DAILY','7':'WEEKLY',month:'MONTHLY',year:'YEARLY',work:'WEEKLY;BYDAY=MO,TU,WE,TH,FR'})[x.repeat])
 if(x.time)lines.push('BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:Напоминание','TRIGGER:-PT15M','END:VALARM')
 lines.push('END:VEVENT')
 }
 lines.push('END:VCALENDAR')
 const folded=lines.map(line=>{
 let parts=[''],n=0
 for(const ch of line){
 const len=enc.encode(ch).length
 if(n+len>75){parts.push(' ');n=1}
 parts[parts.length-1]+=ch;n+=len
 }
 return parts.join('\r\n')
 })
 download(folded.join('\r\n')+'\r\n','family.ics','text/calendar;charset=utf-8')
}
function act(action){
 const [a,id]=action.split(':'),x=db?.items.find(i=>i.id===id)
 if(trial&&['voice','sharetelegram','sharewhatsapp','sharenative','cloud','export','password','wipe','restore','notify','homeread','homeconfig','push','pull','drop','homeopen'].includes(a))fail('Эта функция доступна в личном ежедневнике.')
 switch(a){
 case 'responses':return familyResponses()
 case 'balance':return balanceDay()
 case 'pilot':return pilotLog()
 case 'handoff':return handoff(id)
 case 'auditWeek':return auditWeek()
 case 'dayReview':return dayReview(id)
 case 'ritual':return ritualSetup()
 case 'school':return messageImport()
 case 'relief':return concierge()
 case 'clusters':return clusterReport()
 case 'clusterAdd':return edit('task',{cluster:clusterNames[+id]})
 case 'styles':return chooseSkin()
 case 'routines':return routinePicker()
 case 'routine':return fromRoutine(+id)
 case 'install':return installInfo()
 case 'family':{
 if(trial)fail('Выйдите из демо для подключения к семье.')
 if(document.querySelector('meta[name=bogda-family]'))return location.assign('/family')
 dialog('Семейная доска',field('site','Адрес сервера HTTPS',localStorage.getItem('familySite')||document.querySelector('meta[name=family-origin]')?.content||'','url',true)+'<p>Введите адрес из приглашения без пути /family. Вход откроется в браузере. Личный ежедневник останется здесь.</p>','Открыть',v=>{
 const site=httpsOrigin(v.site)
 if(!site)fail('Укажите адрес вида https://family.example.org')
 localStorage.setItem('familySite',site);modal.close();external(site+'/family')
 })
 return}
 case 'guide':return trial?sandboxGuide():personalGuide()
 case 'guideReset':if(trial)return restartSandbox();return
 case 'guideTime':if(trial)return suggestMeeting();return
 case 'guidePreview':if(trial){person='';render();return handoff('buy')}return
 case 'demo':return trialStart()
 case 'undo':return undoLast()
 case 'find':return finder()
 case 'goalsearch':modal.close();view=7;render();return goalEdit(projects().find(p=>p.id===id))
 case 'notice':return notice(id)
 case 'mode':if(view!==2){view=2;day=today();scrollTo(0,0)}calendarMode=id;weekBase=day;return render()
 case 'shift':weekBase=+id?plus(weekBase||today(),+id):today();day=weekBase;return render()
 case 'plan':return edit('event',{day:id})
 case 'agenda':view=2;day=id;calendarMode='week';if(!weekBase||day<weekBase||day>plus(weekBase,6))weekBase=today();render();$('#d'+day)?.scrollIntoView({block:'center'});return
 case 'close':if(discardAllowed())modal.close();return
 case 'lock':if(trial&&!confirm('Выйти из деморежима? Пробные записи будут удалены.'))return;window.speechSynthesis?.cancel();document.body.hidden=true;return location.reload()
 case 'resetTasks':query=areaFilter=sortChoice=taskState=person='';return render()
 case 'page':sortChoice=taskState='';modal.close();goalFilter='';if(+id===0)weekBase='';view=+id;query='';areaFilter='';render();scrollTo(0,0);return
 case 'person':person=['',...db.people][+id];return render()
 case 'large':return commit({...db,large:!db.large})
 case 'themebar':case 'theme':return commit({...db,theme:!db.theme})
 case 'new':return edit(id)
 case 'edit':return edit(x.kind,x)
 case 'delegate':return db.people.length<2?member(true):edit('task',{},true)
 case 'year':return yearPlanner()
 case 'settings':return preferences()
 case 'member':return member(false)
 case 'childProfile':return member(false,'','Ребёнок')
 case 'profile':return member(false,db.people[+id])
 case 'childEntry':return edit('kid',{child:db.people[+id]})
 case 'childBirthday':return birthday(db.people[+id])
 case 'remove':{
 const n=db.people[+id]
 if(db.items.some(i=>i.owner===n)||db.people.length===1)fail('Сначала переназначьте дела и оставьте хотя бы одного участника')
 if(confirm('Удалить участника '+n+'?'))return commit({...db,people:db.people.filter(p=>p!==n),profiles:profiles().filter(p=>p.name!==n)})
 return}
 case 'delete':case 'use':return deleteItem(x)
 case 'move':return edit(x.kind==='buy'?'stock':'buy',{...x,done:false,completed:'',day:''})
 case 'toggle':return change(toggle(db.items,x),x.done?'Возвращено':'Готово')
 case 'day':day=id;return render()
 case 'month':{const d=date(day);d.setDate(1);d.setMonth(d.getMonth()+Number(id));day=iso(d);return render()}
 case 'notify':if(desktop){localStorage.setItem('familyNotify',localStorage.getItem('familyNotify')==='1'?'0':'1');render()}return
 case 'me':return me()
 case 'password':return passwordDialog()
 case 'batch':return batchBuy()
 case 'later':return reschedule(x)
 case 'goalnew':return goalEdit()
 case 'goedit':return goalEdit(projects().find(p=>p.id===id))
 case 'goaldelete':return removeGoal(id)
 case 'goalstep':return edit('task',{project:id})
 case 'goalopen':person='';areaFilter='';query='';goalFilter=id;view=1;render();scrollTo(0,0);return
 case 'goalclear':goalFilter='';render();return
 case 'template':return templateDialog()
 case 'usetemplate':return chooseTemplate(+id)
 case 'reflection':return reflection()
 case 'share':return shareDialog(id)
 case 'sharecopy':case 'sharenative':case 'sharetelegram':case 'sharewhatsapp':return sendShare(a)
 case 'homeconfig':return homeConfig()
 case 'homeopen':return external(db.home.url)
 case 'homeread':return homeRead()
 case 'homeforget':haResult=null;haRequest='';return commit({...db,home:null})
 case 'capture':return capture()
 case 'voice':{
 if(!confirm('Разрешить диктовку? Браузер может передать аудио во внешний сервис.'))return
 const R=window.SpeechRecognition||window.webkitSpeechRecognition
 if(!R)fail('Распознавание недоступно. Используйте микрофон клавиатуры или Win + H.')
 const r=new R(),input=$('#phrase');r.lang='ru-RU'
 r.onresult=e=>{
 if(!input.isConnected)return
 const value=[input.value.trim(),e.results[0][0].transcript.trim()].filter(Boolean).join('; ')
 if(value.length>input.maxLength)return error('Запись слишком длинная. Сохраните предыдущие дела отдельно.')
 input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}))
 }
 r.onerror=()=>{if(input.isConnected)error('Нет доступа к речи. Используйте клавиатуру или Win + H.')}
 r.onstart=()=>{if(input.isConnected)error('Слушаю…')}
 r.onend=()=>{if(input.isConnected&&$('#err').textContent==='Слушаю…')error('')}
 r.start();modal.addEventListener('close',()=>r.abort(),{once:true});return}
 case 'speak':if(!window.speechSynthesis)fail('Озвучка недоступна')
 {const u=new SpeechSynthesisUtterance($('#brief').textContent);u.lang='ru-RU';speechSynthesis.cancel();speechSynthesis.speak(u);return}
 case 'stats':{
 const t=today(),a=db.items.filter(i=>i.completed>=plus(t,-6)&&i.completed<=t)
 return dialog('Последние 7 дней','<p>Завершено дел — '+a.filter(i=>i.kind!=='buy').length+'. Покупок — '+a.filter(i=>i.kind==='buy').length+'.</p>'+list(a))}
 case 'ical':if(window.FamilyFiles)return FamilyFiles.postMessage('ical');return $('#icalfile').click()
 case 'ics':if(confirm('Экспортировать названия и даты в открытый файл календаря? Для дел со временем будет добавлено напоминание за 15 минут.'))return ics();return
 case 'export':return download(saved,'family-'+today()+'.json')
 case 'restore':if(window.FamilyFiles)return FamilyFiles.postMessage('restore');return $('#file').click()
 case 'wipe':return dialog('Удалить все записи?',field('check','Введите УДАЛИТЬ для подтверждения'),'Удалить',v=>{
 if(v.check!=='УДАЛИТЬ'||saved!==localStorage.getItem(slot))fail('Проверьте ввод и другие вкладки')
 return atomicWrite(()=>{clearVersions();localStorage.removeItem('familyNotify');sendSchedule();localStorage.removeItem(slot);location.reload()})})
 case 'cloud':return cloud()
 case 'push':case 'pull':case 'drop':return transfer(a)
 case 'logout':session=null;return modal.close()
 }
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(b)guard(()=>act(b.dataset.act))})
let last=today(),notified=new Set()
setInterval(()=>{
 if(!db||busy||modal.open||trial)return
 if(last!==today()){last=today();render()}
 if(view===0&&$('#brief'))$('#brief').textContent=briefNow()
 const now=new Date(),hm=pad(now.getHours())+':'+pad(now.getMinutes())
 const due=db.items.filter(x=>!x.done&&!blocked(x)&&x.time&&x.day===today()&&x.time<=hm&&!notified.has(x.id+x.day+x.time)&&(!person||!x.owner||x.owner===person))
 if(due.length){due.forEach(x=>notified.add(x.id+x.day+x.time));dialog('Напоминание',list(due))}
},15000)
