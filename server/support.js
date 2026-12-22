'use strict'
window.supportUI=(()=>{
 const root=$('#supportTools')
 let actor='',staff=false,offset=0,filter='active',version=0,working=false
 const labels={open:'Ждёт ответа',answered:'Ответ отправлен',closed:'Закрыто'}
 const stamp=time=>new Date(time).toLocaleString('ru',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})
 const consent='DeepSeek получит текст в поле выше для обработки в облаке. Уберите персональные данные, коды и пароли. Отправить текст?'
 function reset(){
  actor=''
  offset=0
  filter='active'
  working=false
  version++
  root?.removeAttribute('aria-busy')
  root?.replaceChildren()
 }
 function notice(text){
  const el=$('#ticketNotice')
  if(el)el.textContent=text
 }
 async function step(fn){
  if(working)return
  working=true
  const v=version
  root.setAttribute('aria-busy','true')
  notice('Подождите…')
  try{await fn();if(v===version)notice('')}
  catch(e){if(v===version)notice(e.message||'Повторите запрос.')}
  finally{if(v===version){working=false;root.removeAttribute('aria-busy')}}
 }
 async function call(action,data={}){
  const v=version
  const out=await api('support'+action,{...data,actor})
  if(v!==version||!out||state?.id!==actor||tab!=='support')throw Error('Откройте поддержку заново.')
  return out
 }
 function shell(html){
  root.innerHTML=html+'<p id="ticketNotice" role="status"></p>'
 }
 function form(){
  shell('<button id="ticketBack">Все обращения</button><h2>Новое обращение</h2>'+
   '<p>Поддержка увидит выбранную тему и текст обращения. Не указывайте имена детей, коды входа или пароли.</p>'+
   '<form id="ticketForm"><label>Тема<select id="ticketTopic">'+['Доступ','Доска','Приложение','Мессенджеры','Другое'].map(x=>'<option>'+x+'</option>').join('')+
   '</select></label><label>Что произошло?<textarea id="ticketBody" required maxlength="1500" rows="5" placeholder="Что вы хотели сделать и что увидели на экране?"></textarea></label>'+
   '<button class="primary">Передать в поддержку</button></form>')
  $('#ticketBack').onclick=back
  $('#ticketForm').onsubmit=e=>{
   e.preventDefault()
   step(async()=>{
    const {id}=await call('Open',{topic:$('#ticketTopic').value,body:$('#ticketBody').value})
    $('#ticketForm').remove()
    filter='active';offset=0
    await thread(id)
   })
  }
 }
 function abandon(){
  return !$('#ticketBody')?.value.trim()||confirm('Закрыть несохранённый текст?')
 }
 function back(){if(abandon())step(list)}
 async function list(){
  const {tickets,more}=await call('List',{status:filter,offset})
  shell('<div class="row"><h2>'+(staff?'Очередь поддержки':'Мои обращения')+'</h2>'+
   (staff?'':'<button class="primary" id="ticketNew">Написать</button>')+'</div>'+
   '<p>'+(staff?'В очереди видна тема. Возьмите обращение, чтобы прочитать переписку.':'Только вы и назначенный специалист видите переписку. До пяти активных обращений.')+'</p>'+
   '<div class="row"><select id="ticketFilter" aria-label="Статус обращений"><option value="active">Активные</option>'+
   (staff?'<option value="mine">Взятые мной</option>':'')+'<option value="closed">Закрытые</option></select>'+
   '<button id="ticketReload">Обновить список</button></div>'+
   '<div id="ticketItems"></div><div class="row">'+(offset?'<button id="ticketPrev">Назад</button>':'')+
   (more?'<button id="ticketNext">Дальше</button>':'')+'</div>')
  if(!staff)$('#ticketNew').onclick=()=>{if(!working)form()}
  const change=(next,from)=>step(async()=>{filter=next;offset=from;await list()})
  $('#ticketFilter').value=filter
  $('#ticketFilter').onchange=e=>change(e.target.value,0)
  $('#ticketReload').onclick=()=>step(list)
  if(offset)$('#ticketPrev').onclick=()=>change(filter,offset-25)
  if(more)$('#ticketNext').onclick=()=>change(filter,offset+25)
  if(!tickets.length)$('#ticketItems').textContent='Здесь пока нет обращений.'
  for(const t of tickets){
   const el=document.createElement('article')
   const view=!staff||t.mine
   const claim=!view&&t.status!=='closed'&&(!t.assigned||state.role==='admin')
   el.innerHTML='<h3>'+esc(t.topic)+' · '+esc(t.id.slice(0,6))+'</h3><p>'+labels[t.status]+' · '+stamp(t.updated)+'</p>'+
    (view||claim?'<button>'+(view?'Открыть':t.assigned?'Переназначить себе':'Взять в работу')+'</button>':'<small>Назначено другому специалисту</small>')
   if(view||claim)el.querySelector('button').onclick=()=>step(async()=>{
    if(claim){
     if(t.assigned&&!confirm('Взять обращение себе? Предыдущий специалист потеряет доступ к переписке.'))return
     await call('Claim',{id:t.id,rev:t.rev})
    }
    await thread(t.id)
   })
   $('#ticketItems').append(el)
  }
 }
 async function thread(id,restore=''){
  const t=await call('Thread',{id})
  const open=t.status!=='closed',ref={id,rev:t.rev}
  shell('<div class="row"><button id="ticketBack">Все обращения</button><button id="ticketUpdate">Проверить ответы</button></div>'+
   '<h2>'+esc(t.topic)+' · '+esc(id.slice(0,6))+'</h2><p>'+labels[t.status]+'</p>'+
   '<div id="ticketPosts">'+t.posts.map(p=>'<div class="supportBubble'+(p.staff?' specialist':'')+'"><small>'+(p.staff?'Поддержка':'Автор обращения')+' · '+stamp(p.created)+'</small><div>'+esc(p.body)+'</div></div>').join('')+'</div>'+
   (open?'<form id="ticketForm"><label>Ответ<textarea id="ticketBody" rows="4" required maxlength="1500"></textarea></label>'+
    (staff&&state.deepseek?'<details><summary>Подготовить черновик с DeepSeek</summary><p>Введите обезличенное описание проблемы. История переписки не прикладывается.</p><label>Текст для DeepSeek<textarea rows="3" id="ticketSource" maxlength="3000"></textarea></label><button type="button" id="ticketAI">Отправить описание в DeepSeek</button><p id="ticketSuggestion"></p><button type="button" id="ticketUse" hidden>Перенести в ответ</button></details>':'')+
    '<div class="row"><button class="primary">Отправить ответ</button><button type="button" id="ticketClose">Закрыть обращение</button></div></form>':''))
  $('#ticketPosts').scrollTop=$('#ticketPosts').scrollHeight
  $('#ticketBack').onclick=back
  $('#ticketUpdate').onclick=()=>step(()=>thread(id,$('#ticketBody')?.value))
  if(!open){
   if(!staff){
    const del=document.createElement('button')
    del.textContent='Удалить переписку'
    del.onclick=()=>{
     if(!confirm('Удалить обращение и все ответы с сервера? Копии в резервных архивах могут сохраниться.'))return
     step(async()=>{await call('Delete',ref);await list()})
    }
    root.append(del)
   }
   return
  }
  const box=$('#ticketBody')
  box.value=restore
  $('#ticketClose').onclick=()=>{
   if(!confirm('Закрыть обращение? Отправлять новые ответы будет нельзя.'))return
   step(async()=>{await call('Close',ref);await thread(id)})
  }
  $('#ticketForm').onsubmit=e=>{
   e.preventDefault()
   step(async()=>{
    box.readOnly=true
    try{await call('Reply',{...ref,body:box.value});box.value='';await thread(id)}
    finally{box.readOnly=false}
   })
  }
  if($('#ticketAI'))$('#ticketAI').onclick=()=>step(async()=>{
   const text=$('#ticketSource').value.trim()
   if(!text)throw Error('Введите обезличенное описание проблемы.')
   if(!confirm(consent))return
   const {answer}=await call('Draft',{id,text,kind:'reply',consent:true})
   $('#ticketSuggestion').textContent=answer
   const use=$('#ticketUse')
   use.hidden=false
   use.onclick=()=>{if(!box.value||confirm('Заменить уже набранный ответ?')){box.value=answer;box.focus()}}
  })
 }
 function draw(){
  if(!root||!state||actor===state.id)return
  reset()
  actor=state.id
  staff=['admin','support'].includes(state.role)
  shell('<h2>Поддержка</h2><button id="ticketRetry">Загрузить обращения</button>')
  $('#ticketRetry').onclick=()=>step(list)
  step(list)
 }
 // Existing paste flow stays local unless the user explicitly requests a cloud draft.
 function paste(){
  const box=$('#pasteRows'),parse=$('#parseRows')
  if(!box||!parse||!state?.deepseek||$('#supportExtract'))return
  parse.insertAdjacentHTML('beforebegin','<p>DeepSeek может разобрать текст в облаке. Уберите личные сведения. Добавление на доску только после проверки.</p><button id="supportExtract">Разобрать с DeepSeek</button><button id="supportRestore" hidden>Вернуть исходный текст DeepSeek</button>')
  const ask=$('#supportExtract'),restore=$('#supportRestore')
  let original
  restore.onclick=()=>{if(!busy){box.value=original;restore.hidden=true;ask.hidden=false;batchError('')}}
  ask.onclick=()=>run(async()=>{
   const text=box.value
   if(!text.trim()||text.length>3000)return batchError('Введите от 1 до 3000 символов.')
   if(!confirm(consent))return
   box.readOnly=parse.disabled=ask.disabled=true
   batchError('DeepSeek готовит черновик…')
   try{
    const result=await api('supportDraft',{actor:batchActor,text,kind:batchKind,today:date(new Date()),consent:true})
    if(!result||!box.isConnected||!panel.open)return
    if(!result.rows.length)return batchError('Подходящих строк нет. Заполните список вручную.')
    original=text
    box.value=result.rows.map(x=>(x.day?x.day+' | ':'')+x.title).join('\n')
    restore.hidden=false;ask.hidden=true
    batchError('Проверьте даты и содержание. На доске пока ничего не изменилось.')
   }finally{box.readOnly=parse.disabled=ask.disabled=false}
  })
 }
 const dialog=$('#batchPanel')
 if(dialog)new MutationObserver(paste).observe(dialog,{childList:true})
 return {draw,reset}
})()
// Initial state may have arrived before this deferred feature was parsed.
if(typeof state!=='undefined'&&state&&tab==='support')window.supportUI.draw()
