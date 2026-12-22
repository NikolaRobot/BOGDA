'use strict'
// Only the active board profile can manage its own bot links.
const channelCenter=(()=>{
 const names={telegram:'Telegram',max:'MAX'}
 const pending=new Map()
 let last=null
 const notice=text=>$('#channelNotice').textContent=text
 function clear(channel){
  clearTimeout(pending.get(channel)?.timer)
  pending.delete(channel)
 }
 function reset(){
  for(const channel of pending.keys())clear(channel)
  last=null
  for(const id of ['roleTip','previewText','channelList','channelNotice'])$('#'+id).textContent=''
 }
 function hideCodes(){
  for(const [channel,item] of pending){
   item.command=''
   if(last)render(channel)
  }
 }
 function botUrl(channel,raw){
  if(!raw)return
  try{
   const url=new URL(raw)
   if(url.protocol==='https:'&&url.host===(channel==='telegram'?'t.me':'max.ru')&&!url.username&&!url.password)return url.href
  }catch{}
 }
 function render(channel){
  const {enabled,linked,url}=last[channel],title=names[channel]
  const item=pending.get(channel),link=botUrl(channel,url)
  const root=$('#channelList'),old=$('#channel-'+channel)
  const focused=old?.contains(document.activeElement)
  const article=document.createElement('article')
  article.id='channel-'+channel
  const status=linked?'Подключено':!enabled?'Недоступно':item?'Ожидаем команду':'Не подключено'
  article.innerHTML='<div class="row"><h3>'+title+'</h3><span class="channelState'+(linked?' active':'')+'">'+status+'</span></div>'
  const actions=document.createElement('div')
  actions.className='channelActions'
  function button(label,action,primary=false){
   const b=document.createElement('button')
   b.textContent=label
   b.setAttribute('aria-label',label+' · '+title)
   if(primary)b.className='primary'
   b.onclick=()=>{if(!busy)action()}
   actions.append(b)
  }
  function explain(text){
   const p=document.createElement('p')
   p.textContent=text
   article.append(p)
  }
  if(!enabled){
   explain('Администратору сервера нужно настроить бота '+title+'. Доска работает и без него.')
  }else if(linked){
   explain('Чтобы проверить связь, отправьте /plan вашему боту.')
  }else if(item){
   const until=new Date(item.expires).toLocaleTimeString('ru',{hour:'2-digit',minute:'2-digit',second:'2-digit'})
   if(item.command){
    explain('Скопируйте команду и отправьте её своему боту до '+until+'. Никому не пересылайте код.')
    const code=document.createElement('code')
    code.className='pairCommand'
    code.textContent=item.command
    article.append(code)
    button('Скопировать команду',async()=>{
     try{
      await navigator.clipboard.writeText(item.command)
      notice('Команда скопирована. Вставьте её в личный чат с ботом '+title+'.')
     }catch{notice('Выделите и скопируйте команду вручную.')}
    },true)
   }else explain('Код скрыт после смены окна. Он действует до '+until+'. Если команда уже отправлена, обновите статус.')
  }else{
   explain('Создайте одноразовую команду на 5 минут. Она свяжет этот профиль с личным чатом.')
  }
  if(enabled&&link){
   const a=document.createElement('a')
   a.href=link
   a.textContent='Открыть бота '+title
   a.target='_blank'
   a.rel='noopener noreferrer'
   article.append(a)
  }else if(enabled){
   explain('Уточните адрес бота у администратора семьи.')
  }
  if(enabled&&!linked&&!item?.command)button(item?'Получить новый код':'Получить код',()=>run(()=>pair(channel)),true)
  if(item)button('Обновить статус',()=>run(refresh))
  if(linked||item)button(linked?'Отключить':'Отменить код',()=>{
   if(confirm('Отменить код и отключить связь с '+title+' для вашего профиля?'))run(async()=>{
    const result=await api('unlink',{actor:state.id,channel})
    if(!result)return
    clear(channel)
    last=null
    $('#channelList').textContent=''
    notice('Связь с '+title+' отключена. Выданный код отменён.')
    await refresh()
   })
  })
  if(linked&&enabled&&typeof last[channel].login==='boolean'&&!state.authInfo?.chat){
   const allowed=last[channel].login
   explain(allowed?'Вход разрешён. Отправьте /login в личный чат, чтобы получить код на две минуты.':'Вход через чат выключен. Сводки доступны независимо от входа.')
   button(allowed?'Запретить вход':'Разрешить вход',()=>{
    if(!confirm(allowed?'Отключить вход и завершить сеансы этого бота?':'Любой, у кого есть доступ к этому чату, сможет открыть семейную доску. Разрешить вход?'))return
    run(async()=>{if(await api('chatAccess',{actor:state.id,channel,enabled:!allowed}))await refresh()})
   })
  }
  if(state.authInfo?.chat)actions.replaceChildren()
  article.append(actions)
  if(old)old.replaceWith(article)
  else root.append(article)
  if(focused)article.querySelector('button,a')?.focus({preventScroll:true})
 }
 async function pair(channel){
  const result=await api('pair',{actor:state.id,channel})
  if(!result)return
  clear(channel)
  const {code,expires}=result
  const timer=setTimeout(()=>{
   clear(channel)
   if(last)render(channel)
   notice('Время действия кода истекло. Проверьте статус подключения.')
  },Math.max(0,expires-Date.now()))
  pending.set(channel,{expires,timer,command:document.hidden?'':'/link '+code})
  notice('Одноразовый код для '+names[channel]+' готов.')
  render(channel)
 }
 async function refresh(){
  const {id,role,people}=state
  const hint={
   owner:people.length===1?'Пригласите близких в разделе «Семья», чтобы разделить дела.':'В разделе «Дела» откройте план недели и проверьте нагрузку семьи.',
   member:'Вы можете взять свободное дело и указать свою нагрузку в разделе «Дела на неделю».',
   reader:'Вы можете просматривать планы семьи. Менять общие записи могут участники и владелец.'
  }
  $('#roleTip').textContent=roles[role]+'. '+hint[role]+' Подключение действует только для вашего профиля.'
  if(!last)$('#previewText').textContent='Запрашиваем сводку…'
  let data
  try{data=await api('channels',{actor:id})}
  catch(error){
   hideCodes()
   $('#previewText').textContent='Сводка недоступна. Обновите доску, чтобы повторить запрос.'
   throw error
  }
  if(!data)return
  const previous=last
  last=data
  if($('#previewText').textContent!==data.preview)$('#previewText').textContent=data.preview
  for(const channel of Object.keys(names)){
   const info=data[channel]
   if(info.linked||!info.enabled)clear(channel)
   if(previous&&previous[channel].linked!==info.linked)notice(names[channel]+(info.linked?' подключён. Отправьте /plan для проверки.':' отключён.'))
   if(!previous||JSON.stringify(previous[channel])!==JSON.stringify(info))render(channel)
  }
 }
 return {refresh,reset,hideCodes}
})()
