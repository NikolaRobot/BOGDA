'use strict'
const prettyDay=s=>new Date(s+'T12:00').toLocaleDateString('ru',{weekday:'short',day:'numeric',month:'short'})
function rotationDialog(){
 run(async()=>{
  const actor=state.id,days=nextWeek(),start=days[0]
  const data=await api('rotation',{actor,start})
  if(!data)return
  const {own,budgets,availability,rows,remaining}=data
  function editLimits(){
   batchShow('Моя неделя','<p>Укажите число дел и доступные минуты на каждый день. В дни смены выберите «Выходной». Эти лимиты видят участники доски. Они действуют только для распределения на выбранные даты.</p>'+
    '<div class="availability">'+days.map((day,i)=>'<label>'+prettyDay(day)+'<select aria-label="'+prettyDay(day)+'">'+
    [0,1,2,3,4,5].map(n=>'<option value="'+n+'" '+(own[i]===n?'selected':'')+'>'+(n||'Выходной')+'</option>').join('')+'</select><input aria-label="Минуты '+prettyDay(day)+'" type="number" min="1" max="1440" value="'+budgets[i]+'"></label>').join('')+'</div>'+
    '<p>Ноль исключает день из предложений. Прежние назначения сохраняются. Самостоятельно взять дело можно в любой день.</p><button class="primary" id="saveWeek">Сохранить лимиты</button>')
   $('#saveWeek').onclick=()=>run(async()=>{
    const values=Array.from(panel.querySelectorAll('.availability select'),s=>Number(s.value))
    if(!await api('setAvailability',{actor,start,previous:own,values,previousBudgets:budgets,budgets:Array.from(panel.querySelectorAll(".availability input"),s=>Number(s.value))}))return
    closeBatch();msg('Лимиты сохранены. Откройте неделю для нового расчёта.')
   })
  }
  const people=state.people.filter(p=>p.role!=='reader')
  const editor=state.role==='owner'
  const matrix='<div class="limits"><div></div>'+days.map(d=>'<small>'+prettyDay(d).split(',')[0]+'</small>').join('')+
   people.map(p=>'<b>'+esc(p.name)+'</b>'+days.map(d=>'<span>'+ (availability.find(v=>v.person===p.id&&v.day===d)?.capacity||'–')+'</span>').join('')).join('')+'</div>'
  batchShow('Дела на неделю','<p>'+prettyDay(start)+' — '+prettyDay(days[6])+' · Лимиты по дням</p>'+matrix+
   '<button id="editWeek">Мои лимиты</button>'+
   '<h3>Можно распределить · '+rows.length+'</h3>'+
   '<p>Учитываем минуты за неделю, дорогу и дневные лимиты. Ожидающие ответа дела занимают место. Себе вы берёте дело сразу, остальные получают предложение на 24 часа. Отказы разбираются вручную.</p>'+
   (rows.length?'<div class="batchList">'+rows.map((r,i)=>'<label>'+(editor?'<input type="checkbox" checked value="'+i+'">':'')+
   '<span>'+esc(r.title)+'<small>'+prettyDay(r.day)+' · '+esc(name(r.who))+' · '+r.cost+' мин · лимит '+r.capacity+'</small></span></label>').join('')+'</div>':'')+
   (remaining?'<p>Без предложения · '+remaining+'. Проверьте лимиты или распределите оставшиеся дела позже.</p>':'')+
   (editor&&rows.length?'<button class="primary" id="applyWeek"></button>':!editor?'<p>Назначения подтверждает владелец семьи.</p>':'')+
   (!rows.length&&!remaining?'<p>На эти даты нет свободных дел. Добавьте дело с датой и оставьте исполнителя «Все».</p>':''))
  $('#editWeek').onclick=editLimits
  const apply=$('#applyWeek')
  if(!apply)return
  const selected=()=>Array.from(panel.querySelectorAll('input:checked'),el=>rows[Number(el.value)])
  const count=()=>{apply.disabled=!selected().length;apply.textContent='Подтвердить · '+selected().length}
  $('.batchList').onchange=count
  count()
  apply.onclick=()=>run(async()=>{
   if(start!==date(new Date()))return batchError('Начался новый день. Откройте неделю заново.')
   const result=await api('assignBatch',{actor,start,rows:selected().map(({id,rev,who})=>({id,rev,who}))})
   if(!result)return
   batchShow('Обработано · '+result.count,'<p>До закрытия окна можно отменить предложения и свои назначения. Изменённые карточки сохранятся.</p><button id="undoWeek">Отменить назначения</button>')
   $('#undoWeek').onclick=()=>run(async()=>{
    const out=await api('unassignBatch',{actor,batch:result.batch})
    if(!out)return
    closeBatch();msg('Снято назначений · '+out.removed+'   Сохранено с изменениями · '+out.kept);await refresh()
   })
   await refresh()
  })
 })
}
$('#weeklyPlan').onclick=rotationDialog
