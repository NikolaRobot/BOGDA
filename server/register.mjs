import {configuration,providers,request} from './bots.mjs'
const [channel,flag]=process.argv.slice(2)
try{
 const origin=process.env.BOGDA_ORIGIN
 if(!providers.includes(channel)||!/^https:\/\/[\w.-]+$/.test(origin)||flag&&flag!=='--apply')throw Error()
 const config=configuration(),url=origin+'/hooks/'+channel
 if(!config[channel].enabled)throw Error()
 if(flag==='--apply'){
  await request(channel,config,'register',{url})
  console.log('Подписка зарегистрирована',url)
 }else console.log('Проверка без отправки. Для регистрации добавьте --apply',url)
}catch{
 console.error('Проверьте имя канала (telegram или max), HTTPS-домен, секрет, токен и ответ провайдера.')
 process.exitCode=1
}
