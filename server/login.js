'use strict'
window.loginUI=(()=>{
 const staff=location.pathname==='/admin',portal=staff?'staff':'family'
 const remember=()=>!staff&&$('#remember').checked
 const loginField='<label>Логин или почта<input name="login" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="160" required></label>'
 const passwordField=(name,label,creating=false)=>'<label>'+label+'<input name="'+name+'" type="password" autocomplete="'+(creating?'new-password':'current-password')+'" '+(creating?'minlength="15"':'')+' maxlength="256" required></label>'
 const createFields=passwordField('password','Новый пароль · от 15 символов',true)+passwordField('repeat','Повторите пароль',true)
 const hint='<p class="fine">Логин от 3 до 48 символов. Можно использовать буквы, цифры, точку, дефис и подчёркивание. Почта служит только логином. Письма не отправляются.</p>'
 function checkMatch(data){
  if(data.password!==data.repeat)throw Error('Пароли не совпадают.')
  if([...data.password].length<15||!data.password.trim())throw Error('Введите пароль от 15 символов.')
 }
 function values(form){return Object.fromEntries(new FormData(form))}
 function clear(){
  for(const form of document.querySelectorAll('#auth form'))form.reset()
  for(const details of document.querySelectorAll('#auth details'))details.open=false
  for(const mode of document.querySelectorAll('#auth .method'))mode.onchange()
  $('#remember').checked=false
 }
 async function submit(form,action,data){
  const b=form.querySelector('button[type=submit]')
  b.disabled=true
  try{
   const result=await api(action,{...data,portal})
   if(!result)return
   clear()
   if(action==='passwordReset'){
    $('#signIn').elements.login.value=data.login
    $('#signIn').elements.password.focus()
    msg('Пароль заменён. Войдите и создайте новый резервный код в настройках.')
   }else await refresh()
  }finally{b.disabled=false}
 }
 const panel=$('#auth')
 panel.querySelector('h2').textContent=staff?'Вход для сотрудников':'Вход в семейную доску'
 if(staff){
  $('h1').textContent='Команда BOGDA'
  $('#summary').textContent='Администратор и служба поддержки'
 }
 $('#login').insertAdjacentHTML('beforebegin','<form method="post" id="signIn">'+loginField+passwordField('password','Пароль')+
  '<label class="remember" '+(staff?'hidden':'')+'><input type="checkbox" id="remember">Запомнить на 30 дней на личном устройстве</label>'+
  '<button class="primary" type="submit">Войти</button></form>')
 $('#signIn').onsubmit=e=>{
  e.preventDefault()
  run(()=>submit(e.target,'passwordLogin',{...values(e.target),remember:remember()}))
 }
 $('#login').classList.remove('primary')
 $('#login').insertAdjacentHTML('afterend','<div class="loginLinks"><a href="#join" id="goJoin">Регистрация</a><a id="forgot" href="#recoverPanel">Забыли пароль?</a></div>')
 $('#goJoin').onclick=()=>{
  const mode=$('#join select')
  mode.value='password';mode.onchange()
  $('#join').elements.name.focus()
 }
 $('#forgot').onclick=()=>{
  $('#recoverPanel').open=true
  const mode=$('#recover select')
  mode.value='password';mode.onchange()
  $('#recover').elements.code.focus()
 }
 for(const form of [$('#join'),$('#recover')]){
  const reset=form.id==='recover',b=form.querySelector('button')
  b.type='submit'
  b.insertAdjacentHTML('beforebegin','<label>Способ доступа<select class="method"><option value="key">Ключ устройства</option><option value="password">Логин и пароль</option></select></label><fieldset hidden disabled>'+loginField+hint+createFields+'</fieldset>')
  const mode=form.querySelector('select'),box=form.querySelector('fieldset')
  const original=form.onsubmit
  mode.onchange=()=>{
   const key=mode.value==='key'
   box.disabled=box.hidden=key
   b.textContent=reset?(key?'Заменить ключ':'Установить пароль'):(key?'Создать ключ доступа':'Зарегистрироваться')
   if(key)for(const input of box.querySelectorAll('input'))input.value=''
  }
  mode.onchange()
  form.onsubmit=e=>{
   if(mode.value==='key')return original(e)
   e.preventDefault()
   run(()=>{
    const {login,password,repeat,name,code}=values(form)
    checkMatch({password,repeat})
    if(reset&&!confirm('Заменить все способы входа, закрыть сеансы и отключить ботов?'))return
    return submit(form,reset?'passwordReset':'passwordRegister',{login,password,name,code})
   })
  }
 }
 if(!staff){
  $('#login').insertAdjacentHTML('afterend','<details id="chatBox"><summary>Войти через Telegram или MAX</summary><p>Заранее включите вход во вкладке «Связи». В личном чате с подключённым ботом отправьте /login. Введите код в течение двух минут. Сеанс действует один час без управления доступом.</p><form method="post" id="chatForm"><label>Код от бота<input name="chat" type="password" autocomplete="one-time-code" maxlength="64" required></label><button type="submit">Войти по коду</button></form></details>')
  $('#chatForm').onsubmit=e=>{e.preventDefault();run(()=>submit(e.target,'chatLogin',{code:e.target.elements.chat.value.trim()}))}
 }
 panel.insertAdjacentHTML('beforeend',staff?'<a href="/family">К семейному входу</a>':'<a href="/admin">Вход администратора и поддержки</a>')
 function settings(){
  const info=state.authInfo
  if(!info)return
  const root=$('#accountTools')
  if(info.chat){
   root.innerHTML='<h2>Временный вход через бота</h2><p>Для изменения профиля и управления доступом войдите с паролем или ключом устройства.</p>'
   return
  }
  if(!info.login&&!info.recentKey){
   root.insertAdjacentHTML('beforeend','<p>Чтобы добавить пароль, выйдите и войдите с ключом устройства. Затем откройте настройки в течение пяти минут.</p>')
   return
  }
  root.insertAdjacentHTML('beforeend','<details><summary>'+(info.login?'Изменить пароль':'Добавить вход по паролю')+'</summary><form method="post" id="security">'+(info.login?'<p>Логин <b id="myLogin"></b></p>'+passwordField('current','Действующий пароль'):loginField+hint)+createFields+'<p>Остальные сеансы, старый код восстановления и вход через ботов будут отключены. Существующий ключ устройства сохранится.</p><button class="primary" type="submit">Сохранить пароль</button></form></details>')
  if(info.login)$('#myLogin').textContent=info.login
  $('#security').onsubmit=e=>{e.preventDefault();run(async()=>{
   const data=values(e.target)
   checkMatch(data)
   delete data.repeat
   if(await api('changePassword',{actor:state.id,...data})){
    await refresh();msg('Пароль сохранён. Создайте новый код восстановления.')
   }
  })}
 }
 return {clear,settings,portal,remember}
})()
