async function request(path,method='GET',body){
 const {url,token,api}=session
 let res
 try{res=await fetch(url+path,{method,headers:{apikey:api,...(token?{Authorization:'Bearer '+token}:{}),'Content-Type':'application/json',...(path.startsWith('/rest')?{Prefer:'return=representation'}:{})},body:body&&JSON.stringify(body),signal:AbortSignal.timeout(18000),redirect:'error'})}
 catch{fail('Нет ответа от Supabase. Проверьте адрес и интернет.')}
 if(!res.ok){
 if(res.status===401){session=null;fail('Войдите заново. Проверьте ключ, почту и пароль.')}
 if(res.status===409)fail('Запись уже есть или неверный ID. Получите копию перед изменениями.')
 fail('Ошибка '+res.status+'. Проверьте учётную запись, права и установку setup.sql.')
 }
 return res.json()
}
async function revisionSlot(s){
 const tag=await crypto.subtle.digest('SHA-256',enc.encode([salt,s.url,s.user,s.owner].join('|')))
 return slot+'.'+b64(new Uint8Array(tag))
}
function remember(rev){
 session.rev=rev
 if(rev)localStorage.setItem(session.ref,rev)
 else localStorage.removeItem(session.ref)
}
function clearVersions(){
 for(const k of Object.keys(localStorage))if(k.startsWith(slot+'.'))localStorage.removeItem(k)
}
function cloud(){
 if(session?.token){
 const s=session
 return dialog('Обмен с Supabase','<p class="sub">Ваш ID</p><input readonly value="'+esc(s.user)+'"><p class="sub">Владелец</p><input readonly value="'+esc(s.owner)+'"><p>Передаётся весь зашифрованный ежедневник, включая записи о детях. Получение заменит местные данные после ввода пароля копии.</p><div class="wrap">'+btn('pull','Получить')+btn('push','Отправить','primary')+(s.owner===s.user?btn('drop','Удалить с сервера','warn'):'')+btn('logout','Забыть сеанс')+'</div>')
 }
 dialog('Подключить Supabase','<small>1. Выполните backend/setup.sql в новом проекте. Создайте подтверждённый аккаунт в Authentication. Используйте только свой проект.</small>'+field('url','2. Адрес https://…supabase.co','','url',true)+field('api','Открытый ключ sb_publishable_…','','text',true)+field('email','3. Почта','','email',true)+field('password','Пароль Supabase','','password',true)+field('owner','ID владельца для подключения к его копии')+field('editor','ID второго участника при первой отправке'),'Войти',async v=>{
 const url=v.url.trim().replace(/\/$/,'')
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)||!/^sb_publishable_[\w-]+$/.test(v.api))fail('Проверьте адрес и открытый ключ')
 for(const id of [v.owner,v.editor])if(id&&!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id))fail('Нужен UUID из Authentication')
 session={url,api:v.api}
 const r=await request('/auth/v1/token?grant_type=password','POST',{email:v.email,password:v.password})
 session={...session,token:r.access_token,user:r.user.id,owner:v.owner||r.user.id,editor:v.editor||null}
 session.ref=await revisionSlot(session);session.rev=localStorage.getItem(session.ref)
 cloud()
 })
}
async function transfer(a){
 if(localStorage.getItem(slot)!==saved)fail('Изменения в другой вкладке. Обновите страницу.')
 const s=session,base='/rest/v1/family20',path=base+'?owner_id=eq.'+s.owner
 if(a==='pull'){
 const [remote]=await request(path)
 if(!remote)fail('Нет доступной копии. Проверьте ID владельца и разрешение на доступ.')
 return restore(remote.payload,remote.revision)
 }
 if(a==='drop'){
 if(!confirm('Удалить вашу копию с сервера для обоих участников?'))return
 if(!s.rev)fail('Сначала получите актуальную копию.')
 const rows=await request(path+'&revision=eq.'+s.rev,'DELETE')
 if(!rows.length)fail('Копия изменилась. Получите новую версию.')
 remember(null);modal.close();toast('Облачная копия удалена');return
 }
 if(!confirm('Передать все записи в выбранный проект?'+(s.editor&&!s.rev?' Доступ получит '+s.editor:'')))return
 const payload=saved,revision=uuid()
 if(!s.rev&&s.owner!==s.user)fail('Сначала получите копию владельца')
 const rows=s.rev?await request(path+'&revision=eq.'+s.rev,'PATCH',{payload,revision}):await request(base,'POST',{owner_id:s.owner,editor_id:s.editor,revision,payload})
 if(!rows.length)fail('Кто-то обновил копию. Сохраните местную копию в файл и получите свежую версию.')
 remember(revision);modal.close();toast('Копия отправлена')
}
try{
 if(!crypto.subtle||!crypto.randomUUID)throw Error()
 entry()
 if(['#demo','#year'].includes(location.hash)&&location.protocol!=='file:'){
  const openYear=location.hash==='#year'
  history.replaceState(null,'',location.pathname+location.search)
  trialStart()
  if(openYear)yearPlanner()
 }
}catch{main.textContent='Нет доступа к шифрованию или хранилищу. Откройте файл в актуальном Chrome или Edge в обычном режиме.'}
