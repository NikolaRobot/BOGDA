'use strict'
window.accountUI=(()=>{
 const root=$('#accountTools')
 let timer
 function hide(){clearTimeout(timer);$('#secretBox')?.replaceChildren()}
 function reset(){hide();root.replaceChildren()}
 function display(label,value){
  hide()
  const box=$('#secretBox')
  if(!box||document.hidden)return
  const code=document.createElement('code'),b=document.createElement('button')
  code.textContent=value;b.textContent='Скрыть код';b.onclick=hide
  box.append(label,code,b)
  timer=setTimeout(hide,90000)
 }
 function draw(){
  const {role,id,people,sessions,hasRecovery,blocked=[],words=[]}=state
  const manager=role==='owner'||role==='admin'
  const current=name(id)
  root.innerHTML='<h2>Настройки профиля</h2><p>'+roles[role]+' · активных сеансов '+sessions+'</p>'+
   '<form id="rename"><label>Отображаемое имя<input name="name" maxlength="32" required></label><button>Сохранить имя</button></form>'+
   '<h3>Доступ и восстановление</h3><p>Сохраните одноразовый код отдельно от устройства. Он действует 90 дней и даёт доступ к профилю. При выпуске нового старый код перестанет работать.</p>'+
   '<button data-op="recoveryCode" class="primary">'+(hasRecovery?'Заменить код':'Создать код восстановления')+'</button> '+
   (hasRecovery?'<button data-op="revokeRecovery">Отозвать код</button> ':'')+
   '<button data-op="logoutOthers">Завершить другие сеансы</button><div id="secretBox" role="status"></div>'+
   (role==='admin'?'<h3>Команда поддержки</h3><p>Сотрудники работают с обращениями. Семейные доски им недоступны.</p><button data-op="inviteStaff">Пригласить специалиста</button>':'')+
   (manager?'<h3>Управление доступом</h3><div id="moderation"></div>':'')+
   (role==='owner'?'<form id="rules"><h3>Фильтр новых публикаций</h3><label>Слова или фразы, по одной в строке<textarea name="words" rows="4" maxlength="1230"></textarea></label><p>До 30 фраз по 2–40 символов. Проверяются имена, дела, покупки, ингредиенты и комментарии. Оставьте поле пустым для отключения.</p><button>Сохранить фильтр</button></form>':'')
  $('#rename').elements.name.value=current
  const call=(op,extra={})=>api(op,{actor:id,...extra})
  function save(form,op,values){
   form.onsubmit=e=>{e.preventDefault();run(async()=>{if(await call(op,values())){await refresh();msg('Изменения сохранены')}})}
  }
  save($('#rename'),'rename',()=>({name:$('#rename').elements.name.value}))
  if(role==='owner'){
   const input=$('#rules').elements.words
   input.value=words.join('\n')
   save($('#rules'),'setWords',()=>({words:input.value.split('\n').map(s=>s.trim()).filter(Boolean)}))
  }
  if(manager){
   const active=people.filter(p=>['support','member','reader'].includes(p.role))
   for(const p of [...active,...blocked]){
    const banned=blocked.includes(p),line=document.createElement('p'),b=document.createElement('button')
    b.textContent=banned?'Разблокировать':'Заблокировать'
    b.dataset.op=banned?'unban':'ban';b.dataset.id=p.id
    line.append(p.name+' · '+roles[p.role]+' ',b);$('#moderation').append(line)
   }
   if(!active.length&&!blocked.length)$('#moderation').textContent='Нет участников для управления.'
  }
  root.onclick=e=>{
   const {op,id:target}=e.target.dataset
   if(!op)return
   const prompt={ban:'Закрыть доступ, отозвать сеансы и связи, вернуть незавершённые дела всем?',unban:'Восстановить доступ по прежнему ключу?',revokeRecovery:'Отозвать код восстановления?',logoutOthers:'Завершить остальные сеансы?',recoveryCode:hasRecovery?'Заменить предыдущий код?':''}[op]
   if(prompt&&!confirm(prompt))return
   run(async()=>{
    const result=await call(op,{id:target})
    if(!result)return
    await refresh()
    if(result.code)display(op==='inviteStaff'?'Приглашение на 15 минут':'Запишите код. Он скроется через 90 секунд или при смене окна.',result.code)
    else msg('Готово')
   })
  }
 }
 return {draw,reset,hide}
})()
$('#findCard').oninput=draw
$('#scope').onchange=$('#order').onchange=draw
$('#clearFilters').onclick=()=>{$('#scope').value=$('#order').value=$('#findCard').value='';draw()}
for(const [label,value] of [['Сегодня',0],['Завтра',1],['На мне','me'],['🏠','🏠'],['🎒','🎒'],['🛒','🛒'],['⭐','⭐']]){
 const b=document.createElement('button')
 b.textContent=label;b.type='button'
 b.onclick=()=>{
  if(typeof value==='number'){
   if(tab==='buy')return msg('Покупки хранятся без даты.')
   fields.day.value=nextWeek()[value];fields.day.dispatchEvent(new Event('change'))
  }else if(value==='me')fields.who.value=state.id
  else{
   const t=fields.title
   if(t.value.length+value.length+1<=160)t.setRangeText(value+' ',t.selectionStart,t.selectionEnd,'end')
  }
  fields.title.focus()
 }
 $('#quickTools').append(b)
}
