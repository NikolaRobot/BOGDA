// The only fields crossing the diary boundary are those in the preview.
async function boardRequest(action,payload){
 let response
 try{
  response=await fetch('/api/'+action,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},
   body:JSON.stringify(payload),signal:AbortSignal.timeout(12000)})
 }catch{fail('Связь прервана. Проверьте доску перед повторной попыткой.')}
 if(response.status===401&&action==='roster')return null
 if(!response.ok)fail(({401:'Войдите в раздел «Вместе» и повторите.',403:'Недостаточно прав.',409:'Изменился аккаунт или состав семьи. Откройте выбор заново.',413:'На доске нет места.'})[response.status]||'Не удалось выполнить действие. Проверьте доску.')
 return response.json()
}

async function handoff(kind){
 const session=db
 const direct=!trial&&!!document.querySelector('meta[name=bogda-family]')
 const items=sorted(db.items.filter(x=>!x.done&&(x.kind===kind||direct&&kind==='task'&&x.kind==='event')&&matchesPerson(x)))
 const rows=items.map(x=>({kind,title:(x.title+(kind==='buy'&&x.qty?' — '+x.qty:'')).trim().replace(/\s+/g,' '),day:kind==='task'?x.day:'',...(direct&&kind==='task'?{minutes:x.minutes||30,atTime:x.time||''}:{})}))
 const label=kind==='task'?'Дела':'Покупки'
 if(!rows.length)return dialog(label+' для семьи','<p>В этом списке нет открытых записей.</p>')
 const roster=direct?await boardRequest('roster',{}):null
 if(direct&&!roster)return dialog('Вход в семью','<p>Войдите на доску «Вместе» в этом браузере, затем вернитесь в личный план. Ничего ещё не передано.</p><a class="pill" href="/family" target="_blank" rel="noopener">Открыть «Вместе» в новой вкладке</a>')
 const actor=roster?.id
 if(roster?.role==='reader')fail('Читатель может только просматривать доску.')
 const account=roster?.people.find(p=>p.id===actor)
 if(direct&&!account)fail('Обновите страницу и войдите в семью заново.')
 const header=direct?'<p>Вы вошли как <b>'+esc(account.name)+'</b>. Копии увидят все участники доски «Вместе».</p>'+
  select('who','Кому предложить · срок ответа 24 ч',Object.fromEntries([['','Все'],...roster.people.map(p=>[p.id,p.name])]),''):
  '<p>Выберите строки для копирования. Затем на доске «Вместе» откройте «'+(kind==='buy'?'Купить':'Дела')+'» → «Вставить список».</p>'
 dialog(label+' для семьи',header+'<small>Только показанные строки. Заметки, повторы и связи останутся в личном плане. До 50 строк за раз.</small>'+
  '<input type="search" id="pickSearch" aria-label="Отбор записей" placeholder="Найти в списке">'+
  '<div class="handoffList">'+rows.map((r,i)=>'<label class="proposal"><input name="pick'+i+'" type="checkbox" '+(r.title.length>160?'disabled':'')+'><span>'+esc(r.title)+
  '<small>'+esc(r.day?fmt(r.day):'Покупка')+(r.minutes?' · '+esc(r.atTime)+' · '+r.minutes+' мин':'')+(r.title.length>160?' · сократите до 160 символов':'')+'</small></span></label>').join('')+'</div>',
  direct?'Добавить на доску':'Подготовить текст',async v=>{
   const picked=rows.filter((_,i)=>v['pick'+i])
   if(!picked.length||picked.length>50)fail('Отметьте от 1 до 50 строк.')
   if(!direct){
    if(trial&&kind==='buy'){sandbox.preview=true;drawSandbox()}
    const body=picked.map(x=>(x.day?x.day+' | ':'')+x.title).join('\n')
    return dialog('Список для семьи','<label>Для раздела «'+(kind==='buy'?'Купить':'Дела')+'»<textarea id="shareText" rows="7" readonly>'+esc(body)+'</textarea></label>'+btn('sharecopy','Копировать','primary')+'<p>Вставьте текст в «Вставить список» на семейной доске. Изменения сохраняются только после подтверждения на доске.</p>')
   }
   if(db!==session)fail('Дневник изменился. Повторите выбор.')
   const selected=items.filter((_,i)=>v['pick'+i])
   const result=await boardRequest('batch',{actor,who:v.who,rows:picked})
   if(db!==session)return
   const links=new Map((result.links||[]).map(r=>[selected[r.rowIndex].id,r.id]))
   if(links.size)await commit({...db,items:db.items.map(x=>links.has(x.id)?{...x,boardCard:links.get(x.id),boardActor:actor}:x)})
   dialog('Доска «Вместе»','<p>Добавлено · '+result.count+'<br>Пропущено совпадений · '+result.skipped+'</p><p>Статус доступен через «Ответы семьи». Завершение в дневнике подтверждается отдельно.</p>'+
    (result.batch?'<small>До закрытия окна можно убрать добавленные записи, которых ещё никто не касался.</small>':'')+btn('family','Открыть доску','pill'),
    result.batch?'Отменить добавление':null,async()=>{
     const before=db
     const r=await boardRequest('withdraw',{actor,batch:result.batch})
     if(before&&db===before&&r.removed){
      const removed=new Set(links.values())
      if(r.removed<removed.size){
       const board=await boardRequest('responses',{})
       if(db!==before||board.id!==actor)fail('Профиль изменился. Проверьте ответы семьи.')
       for(const card of board.cards)removed.delete(card.id)
      }
      await commit({...db,items:db.items.map(x=>x.boardActor===actor&&links.get(x.id)===x.boardCard&&removed.has(x.boardCard)
       ?{...x,boardCard:undefined,boardActor:undefined}:x)})
     }
     modal.close();toast('Удалено · '+r.removed+'   Сохранено с изменениями · '+r.kept)
    })
  })
 const boxes=[...modal.querySelectorAll('.proposal')]
 $('#pickSearch').onkeydown=e=>{if(e.key==='Enter')e.preventDefault()}
 $('#pickSearch').oninput=e=>{
  const term=e.target.value.trim().toLowerCase()
  boxes.forEach((el,i)=>{el.hidden=!el.querySelector('input').checked&&!rows[i].title.toLowerCase().includes(term)})
 }
 const submit=modal.querySelector('form button.primary'),caption=submit.textContent
 function updateSelection(){
  const n=modal.querySelectorAll('input:checked').length
  submit.disabled=!n||n>50
  submit.textContent=caption+' · '+n
 }
 modal.querySelector('form').onchange=updateSelection
 updateSelection()
}

function responseButton(){
 return !trial&&document.querySelector('meta[name=bogda-family]')&&db.items.some(x=>x.boardCard)?btn('responses','Ответы семьи','pill'):''
}
async function familyResponses(){
 if(trial||!document.querySelector('meta[name=bogda-family]'))return
 const before=db
 const board=await boardRequest('responses',{})
 if(db!==before)return
 const rows=db.items.filter(x=>x.boardActor===board.id&&x.boardCard)
 const byId=new Map(board.cards.map(c=>[c.id,c]))
 const finished=new Map()
 const lines=rows.map((x,i)=>{
  const c=byId.get(x.boardCard)
  if(c?.done&&!x.done)finished.set(i,x)
  const status=!c?'Связь недоступна':c.done?'Готово':c.who?'Взято в работу':({waiting:'Ждём ответа',expired:'Срок ответа истёк',declined:'Отказ',cancelled:'Отменено'})[c.status]||'Нет исполнителя'
  return '<label class="proposal">'+(finished.has(i)?'<input type="checkbox" name="mark'+i+'">':'')+'<span>'+esc(x.title)+'<small>'+status+(c?.day?' · '+esc(c.day)+' '+esc(c.atTime):'')+(x.done?' · завершено в дневнике':'')+'</small></span></label>'
 }).join('')
 dialog('Ответы семьи','<p>Снимок на '+new Date().toLocaleTimeString('ru')+'. Изменения времени сверяйте вручную. Отметьте выполненные дела, чтобы завершить их и здесь.</p>'+ (lines||'<p>Нет связей с этим аккаунтом.</p>')+btn('family','Открыть доску','pill'),finished.size?'Завершить выбранное':null,async v=>{
  const selected=[...finished].filter(([i])=>v['mark'+i]).map(([,x])=>x)
  if(!selected.length)fail('Отметьте выполненные записи.')
  const current=await boardRequest('responses',{})
  if(db!==before||current.id!==board.id||selected.some(x=>!current.cards.some(c=>c.id===x.boardCard&&c.done&&c.rev===byId.get(c.id).rev)))fail('Состояние изменилось. Откройте ответы заново.')
  let next=db.items
  for(const x of selected)next=toggle(next,x)
  await change(next,'Обновлено · '+selected.length)
 })
}

const pilotFields={minutes:'Минуты на согласование и напоминания',plans:'Всего обязательств со сроком сегодня',missed:'Из них пропущено',offers:'Предложено другим со сроком сегодня',quiet:'Из них выполнено вовремя без ручных напоминаний'}
function validPilot(rows){
 return Array.isArray(rows)&&rows.length<=366&&new Set(rows.map(r=>r?.day)).size===rows.length&&rows.every(r=>r&&dateOK(r.day)&&['base','app'].includes(r.period)&&Object.keys(pilotFields).every(k=>Number.isInteger(r[k])&&r[k]>=0&&r[k]<=1440)&&r.missed<=r.plans&&r.offers<=r.plans&&r.quiet<=Math.min(r.offers,r.plans-r.missed))
}
function pilotLog(){
 const rows=db.pilot||[]
 const pct=(n,d)=>d?(100*n/d).toFixed(1)+'%':'нет данных'
 const groups={base:'До BOGDA',app:'С BOGDA'}
 const summary=Object.entries(groups).map(([key,label])=>{
  const part=rows.filter(r=>r.period===key),sum=k=>part.reduce((a,r)=>a+r[k],0)
  return '<p><b>'+label+' · дней '+part.length+'</b><br>Минут в день · '+(part.length?(sum('minutes')/part.length).toFixed(1):'—')+'<br>Без напоминаний · '+pct(sum('quiet'),sum('offers'))+' из '+sum('offers')+'<br>Срывы · '+pct(sum('missed'),sum('plans'))+' из '+sum('plans')+'</p>'
 }).join('')
 dialog('Дневник пилота','<p>Добровольный учёт в этом дневнике. Ведите 14 дней до начала и 28 дней с приложением. Повторная запись за день заменяет предыдущую.</p>'+summary+
 '<label>Дата<input name="logDay" type="date" required max="'+today()+'" value="'+today()+'"></label>'+select('period','Период',groups,'base')+
 Object.entries(pilotFields).map(([k,label])=>'<label>'+label+'<input name="'+k+'" type="number" required min="0" max="1440" value="0"></label>').join('')+
 '<button type="button" id="exportPilot">Выгрузить только показатели</button><button id="clearPilot" type="button">Очистить замеры</button>','Сохранить день',async v=>{
  const row={day:v.logDay,period:v.period}
  for(const k of Object.keys(pilotFields))row[k]=Number(v[k])
  const pilot=[...rows.filter(r=>r.day!==row.day),row]
  if(!validPilot(pilot)||row.day>today())fail('Проверьте количество дел и дату. Хранится до 366 дней.')
  await commit({...db,pilot});toast('Показатели сохранены')
 })
 const form=modal.querySelector('form').elements
 form.logDay.onchange=()=>{
  const r=rows.find(r=>r.day===form.logDay.value)
  for(const k of Object.keys(pilotFields))form[k].value=r?.[k]??0
  if(r)form.period.value=r.period
 }
 form.logDay.onchange()
 $('#exportPilot').onclick=()=>download(JSON.stringify(rows.map(r=>Object.fromEntries(['day','period',...Object.keys(pilotFields)].map(k=>[k,r[k]])))),'BOGDA-pilot.json')
 $('#clearPilot').onclick=()=>{if(confirm('Удалить все замеры из этого дневника?'))guard(()=>commit({...db,pilot:[]}))}
}
