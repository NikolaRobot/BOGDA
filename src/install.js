// Available only on web builds. No remote service is required for the diary.
let installEvent
window.addEventListener('beforeinstallprompt',e=>{
 e.preventDefault()
 installEvent=e
})
window.addEventListener('appinstalled',()=>{
 installEvent=null
 toast('Приложение установлено')
})
async function installInfo(){
 if(installEvent){
  const prompt=installEvent
  installEvent=null
  await prompt.prompt()
  return
 }
 const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone
 const text=standalone?'Окно приложения уже открыто.':'В Chrome или Edge откройте меню браузера и выберите установку приложения. На iPhone в Safari откройте меню «Поделиться» и выберите «На экран Домой». Доступность установки зависит от браузера.'
 dialog('BOGDA · 31 RC3','<p>'+text+'</p><p id="installState" role="status">Проверяю автономный режим…</p><p>Сохраните резервную копию через «Ещё». Установка иконки не переносит записи с другого устройства. Для общей доски нужно подключение к семейному серверу.</p>')
 let ready=false
 try{
  const url=new URL('./index.html',location.href)
  ready=!!(navigator.serviceWorker?.controller&&await caches.match(url.href))
 }catch{}
 if($('#installState'))$('#installState').textContent=ready?'Копия ежедневника доступна без сети.':'Автономный режим ещё не подтверждён. Откройте ежедневник повторно при наличии сети.'
}
