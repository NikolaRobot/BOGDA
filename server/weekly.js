'use strict'
// A batch is owned by the user who previewed it. Never silently change that user.
const panel=$('#batchPanel')
let batchActor='',batchRows=[],batchKind='',undoId='',batchMode='',menuSnapshot=null
const normalized=s=>s.trim().toLowerCase().replace(/\s+/g,' ')
function closeBatch(){
 panel.close()
 panel.innerHTML=''
 batchRows=[]
 menuSnapshot=null
 batchActor=undoId=batchMode=''
}
function batchShow(title,html){
 clearTimeout(timer);$('#msg').textContent=''
 panel.innerHTML='<div class="row"><h2>'+title+'</h2><button id="dismiss" aria-label="Закрыть">×</button></div>'+
 html+'<p role="status" id="batchMessage"></p>'
 $('#dismiss').onclick=()=>{if(!busy)closeBatch()}
 if(!panel.open)panel.showModal()
 panel.scrollTop=0
}
function batchError(text){$('#batchMessage').textContent=text}
function beginBatch(){
 batchActor=state.id
 batchKind=tab==='meal'?'buy':tab
 batchMode=tab==='meal'?'menu':'paste'
 if(batchMode==='menu')return menuList()
 const help=tab==='buy'?'Один товар в строке.':'Одно дело в строке. Можно указать дату, например 2027-01-15 | Забрать форму.'
 batchShow(tab==='buy'?'Покупки для семьи':'Дела для семьи','<label>'+help+'<textarea id="pasteRows" rows="8" maxlength="15000"></textarea></label><button id="parseRows" class="primary">Проверить список</button>')
 if(state.drafts){
  const box=$('#pasteRows'),parse=$('#parseRows')
  parse.insertAdjacentHTML('beforebegin','<p>Можно отправить только введённый текст в Ollama на компьютере владельца сервера. Не вводите личные сведения. Проверьте результат перед добавлением.</p><button id="extractDraft">Разобрать с ИИ</button><button id="restoreText" hidden>Вернуть исходный текст</button>')
  const ask=$('#extractDraft'),restore=$('#restoreText')
  let source
  restore.onclick=()=>{box.value=source;restore.hidden=true;ask.hidden=false;batchError('')}
  ask.onclick=()=>run(async()=>{
   if(!box.value.trim()||box.value.length>3000)return batchError('Введите от 1 до 3000 символов.')
   source=box.value
   box.readOnly=parse.disabled=ask.disabled=true
   batchError('Готовлю черновик…')
   try{
    const out=await api('draft',{actor:batchActor,today:date(new Date()),kind:batchKind,text:source})
    if(!out||!panel.open)return
    if(!out.rows.length)return batchError('Подходящих строк не найдено. Можно заполнить список вручную.')
    box.value=out.rows.map(r=>(r.day?r.day+' | ':'')+r.title).join('\n')
    restore.hidden=false;ask.hidden=true
    batchError('Черновик ИИ. Проверьте даты, названия и количество. На доске пока ничего не изменилось.')
   }finally{box.readOnly=parse.disabled=ask.disabled=false}
  })
 }
 $('#parseRows').onclick=()=>{
  const lines=$('#pasteRows').value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
  if(!lines.length||lines.length>50)return batchError('Введите от 1 до 50 строк.')
  const rows=[]
  for(const line of lines){
   const match=batchKind==='task'&&line.match(/^(\d{4}-\d{2}-\d{2})\s*\|\s*(.*)$/)
   const day=match?match[1]:'',title=match?match[2].trim():line
   if(day&&(!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day))return batchError('Проверьте дату в строке '+(rows.length+1))
   if(!title||title.length>160)return batchError('Нужно от 1 до 160 символов в строке '+(rows.length+1))
   rows.push({kind:batchKind,day,title})
  }
  reviewRows(rows)
 }
}
function menuList(){
 const week=nextWeek()
 const meals=state.cards.filter(c=>c.kind==='meal'&&!c.done&&week.includes(c.day))
 menuSnapshot={from:week[0],to:week[6],cards:meals.map(c=>[c.id,c.rev])}
 const rows=[]
 for(const c of meals){
  for(const title of c.ingredients.split(/[,;\n]/).map(s=>s.trim()).filter(Boolean)){
   rows.push({kind:'buy',title,day:'',source:c.title})
  }
 }
 reviewRows(rows,meals.length)
}
function reviewRows(rows,mealCount){
 const key=r=>JSON.stringify([r.kind,r.day,normalized(r.title)])
 const existing=new Set(state.cards.filter(c=>!c.done).map(key))
 const merged=new Map()
 const skipped=new Set()
 let long=0
 for(const row of rows){
  if(row.title.length>160){long++;continue}
  const k=key(row)
  if(existing.has(k)){skipped.add(k);continue}
  if(!merged.has(k))merged.set(k,{...row,sources:new Set()})
  if(row.source)merged.get(k).sources.add(row.source)
 }
 batchRows=Array.from(merged.values())
 const menu=batchMode==='menu'
 const caption=menu?'Меню на 7 дней':'Проверка списка'
 const detail=(menu?'С сегодняшнего дня · Блюд · '+mealCount+' · ':'')+'Новых записей · '+batchRows.length+' · Уже на доске · '+skipped.size
 const options=state.people.filter(p=>p.role!=='reader').map(p=>'<option value="'+p.id+'">'+esc(p.name)+'</option>').join('')
 batchShow(caption,'<p>'+detail+'</p>'+(long?'<p>Слишком длинные строки пропущены · '+long+'</p>':'')+
 (batchRows.length?'<label>Кому предложить · 24 часа на ответ<select id="assignee"><option value="">Все</option>'+options+'</select></label>'+
 '<p>Уберите лишнее. Все участники увидят выбранные записи. За раз можно добавить до 50.</p>'+
 '<div class="batchList">'+batchRows.map((row,i)=>'<label><input type="checkbox" value="'+i+'" '+(i<50?'checked':'')+'><span>'+esc(row.title)+
 '<small>'+esc(row.day||Array.from(row.sources).join(' · '))+'</small></span></label>').join('')+'</div>'+
 '<button class="primary" id="publishBatch"></button>':menu?'<p>Нет новых ингредиентов. Добавьте блюда с ингредиентами на ближайшие семь дней.</p>':'<p>Все записи уже есть на доске.</p>'))
 if(!batchRows.length)return
 const publish=$('#publishBatch')
 const checked=()=>[...panel.querySelectorAll('input:checked')]
 function count(){
  const n=checked().length
  publish.disabled=!n||n>50
  publish.textContent=(batchKind==='buy'?'Добавить в покупки':'Добавить в дела')+' · '+n
 }
 $('.batchList').onchange=count
 count()
 publish.onclick=()=>run(async()=>{
  const actor=batchActor,kind=batchKind
  const rows=checked().map(el=>{const {title,day}=batchRows[+el.value];return {title,kind,day}})
  if(menuSnapshot&&menuSnapshot.from!==date(new Date()))return batchError('Начался новый день. Откройте меню заново.')
  const result=await api('batch',{actor,who:$('#assignee').value,rows,menu:menuSnapshot})
  if(!result)return
  if(!panel.open||actor!==batchActor)return refresh()
  undoId=result.batch
  batchShow('Готово','<p>Добавлено · '+result.count+' · Совпадений пропущено · '+result.skipped+'</p>'+
   (undoId?'<p>До закрытия окна можно убрать новые записи. Изменённые другими участниками останутся на доске.</p><button id="withdrawBatch">Отменить добавление</button>':'')+
   '<button id="goBatch" class="primary">'+(kind==='buy'?'К покупкам':'К делам')+'</button>')
  $('#goBatch').onclick=()=>{
   if(busy)return
   if(tab!==kind&&(fields.title.value||fields.ingredients.value)&&!confirm('Сбросить черновик?'))return
   closeBatch()
   if(tab!==kind){tab=kind;form.reset()}
   draw()
  }
  if(undoId)$('#withdrawBatch').onclick=()=>run(async()=>{
   const r=await api('withdraw',{actor,batch:undoId})
   if(!r)return
   closeBatch();msg('Удалено · '+r.removed+'   Сохранено с изменениями · '+r.kept);await refresh()
  })
  await refresh()
 })
}
$('#batchOpen').onclick=()=>{if(!busy&&state&&state.role!=='reader')beginBatch()}
panel.oncancel=e=>{e.preventDefault();if(!busy)closeBatch()}
