// Conservative local iCalendar import. Unsupported events are counted and skipped.
function parseIcalDate(value,params){
 const m=value.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/)
 if(!m)return null
 let day=m[1]+'-'+m[2]+'-'+m[3],time=m[4]?m[4]+':'+m[5]:''
 if(!dateOK(day)||time&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)||m[6]&&Number(m[6])>59)return null
 const tz=params.match(/(?:^|;)TZID=(?:"([^"]+)"|([^;]+))/i)
 if(tz){
  if(!time||m[7])return null
  try{
   const f=new Intl.DateTimeFormat('en-GB',{timeZone:tz[1]||tz[2],year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'})
   const wall=d=>{const p=Object.fromEntries(f.formatToParts(new Date(d)).map(i=>[i.type,i.value]));return Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute,+p.second)}
   const candidate=Date.parse(day+'T'+time+':'+m[6]+'Z')
   const points=[candidate-86400000,candidate,candidate+86400000]
   const matches=[...new Set(points.map(ms=>candidate-(wall(ms)-ms)))].filter(ms=>wall(ms)===candidate)
   // Ambiguous and nonexistent local times during DST transitions are skipped.
   if(matches.length!==1)return null
   const local=new Date(matches[0]);day=iso(local);time=pad(local.getHours())+':'+pad(local.getMinutes())
  }catch{return null}
 }else if(m[7]){const d=new Date(day+'T'+time+':'+m[6]+'Z');day=iso(d);time=pad(d.getHours())+':'+pad(d.getMinutes())}
 return {day,time}
}
function calendarEvents(text){
 if(typeof text!=='string'||text.length>1000000||!/^BEGIN:VCALENDAR\s*$/mi.test(text))fail('Выберите файл iCalendar (.ics) до 1 МБ')
 const lines=text.replace(/\r?\n[ \t]/g,'').split(/\r?\n/)
 const changes=[],events=[];let event=null,skipped=0,depth=0
 const unescape=v=>v.replace(/\\([nN,;\\])/g,(_,ch)=>/[nN]/.test(ch)?' ':ch).trim()
 for(const raw of lines){
 const line=raw.trimEnd()
 if(line==='BEGIN:VEVENT'){event={};depth=0;continue}
 if(!event)continue
 if(line.startsWith('BEGIN:')){depth++;continue}
 if(line==='END:VEVENT'){
 const title=unescape(event.SUMMARY||''),d=event.DTSTART&&parseIcalDate(event.DTSTART.value,event.DTSTART.params)
 const uid=event.UID&&event.UID.length<=255?event.UID:''
 const sequence=/^\d{1,9}$/.test(event.SEQUENCE||'')?Number(event.SEQUENCE):0
 if(event.STATUS==='CANCELLED'&&uid&&!event['RECURRENCE-ID']&&!event.RRULE&&!event.RDATE){
  changes.push({externalId:uid,sequence,cancel:true});event=null;continue
 }
 if(!d||!title||title.length>300||event.RRULE||event.RDATE||event['RECURRENCE-ID']||event.STATUS==='CANCELLED'){skipped++;event=null;continue}
 let minutes=0
 if(event.DTEND&&d.time){
  const end=parseIcalDate(event.DTEND.value,event.DTEND.params)
  if(end?.time){const n=Math.round((new Date(end.day+'T'+end.time)-new Date(d.day+'T'+d.time))/60000);if(n>0&&n<=480)minutes=n}
 }
 events.push({externalId:uid,sequence,kind:'event',id:uuid(),title,day:d.day,time:d.time,minutes,area:'family',owner:person})
 event=null;continue
 }
 if(line.startsWith('END:')){depth=Math.max(0,depth-1);continue}
 if(depth)continue
 const ix=line.indexOf(':');if(ix<0)continue
 const key=line.slice(0,ix).split(';')[0].toUpperCase(),value=line.slice(ix+1)
 if(key==='DTSTART'||key==='DTEND')event[key]={value,params:line.slice(0,ix)}
 else if(['UID','SEQUENCE','SUMMARY','RRULE','RDATE','RECURRENCE-ID','STATUS'].includes(key))event[key]=value
 }
 return {events,skipped,changes}
}
function importCalendar(text){
 if(!db)return toast('Сначала откройте ежедневник')
 try{
  const original=db
  const {events,changes,skipped}=calendarEvents(text)
  const makeKey=x=>[x.title.toLowerCase(),x.day,x.time||'',x.owner||''].join('\0')
  const prior=db.items.filter(i=>i.kind==='event')
  const seen=new Set(prior.map(makeKey)),unique=[],edits=[],counts=new Map()
  const incoming=[...events,...changes]
  for(const x of incoming)if(x.externalId)counts.set(x.externalId,(counts.get(x.externalId)||0)+1)
  const indexed=new Map()
  for(const x of prior)if(x.externalId&&(x.owner||'')===(person||''))indexed.set(x.externalId,indexed.has(x.externalId)?null:x)
  let ignored=skipped,dup=0
  for(const x of incoming){
   const key=x.externalId,old=key?indexed.get(key):undefined
   if(key&&counts.get(key)>1||old===null||x.cancel&&!old){ignored++;continue}
   if(old){
    if(old.done||old.generated||repeatLabel[old.repeat]||x.sequence<(old.sequence||0)||x.cancel&&db.items.some(i=>i.after===old.id||i.previous===old.id)){ignored++;continue}
    if(!x.cancel&&makeKey(x)===makeKey(old)&&x.minutes===old.minutes&&x.sequence===(old.sequence||0)){dup++;continue}
    if(!x.cancel&&makeKey(x)!==makeKey(old)&&seen.has(makeKey(x))){ignored++;continue}
    edits.push({old,x})
    if(!x.cancel)seen.add(makeKey(x))
   }else if(!seen.has(makeKey(x))){unique.push(x);seen.add(makeKey(x))}
   else dup++
  }
  if(unique.length+edits.length>100)fail('Импортируйте до 100 изменений за один раз')
  const describe=x=>esc(x.title+' · '+fmt(x.day)+' '+(x.time||'')+(x.minutes?' · '+x.minutes+' мин':''))
  dialog('Импорт календаря','<p>Новых событий: '+unique.length+'. Повторов: '+dup+'. Пропущено: '+ignored+'. Изменений: '+edits.length+'.</p><small>Переносы и отмены отдельных событий с тем же UID отмечайте вручную. Общая доска не изменится. Серии, неоднозначные часы и устаревшие версии пропускаются.</small>'+
   edits.map(({old,x},i)=>'<label class="importrow"><input type="checkbox" name="edit'+i+'"><span><strong>'+(x.cancel?'Отменить':'Изменить')+'</strong><small>'+describe(old)+'</small>'+(x.cancel?'':'<small>→ '+describe(x)+'</small>')+'</span></label>').join('')+
   unique.map((x,i)=>'<label class="importrow"><input type="checkbox" name="item'+i+'" checked><span>'+describe(x)+'</span></label>').join(''), unique.length+edits.length?'Применить выбранное':null,v=>{
   if(original!==db)fail('Дневник изменился. Откройте файл заново.')
   const chosen=unique.filter((_,i)=>v['item'+i])
   const updates=new Map(edits.filter((_,i)=>v['edit'+i]).map(({old,x})=>[old.id,x]))
   if(!chosen.length&&!updates.size)fail('Выберите хотя бы одно событие')
   const items=db.items.flatMap(old=>{
    const x=updates.get(old.id)
    if(!x)return [old]
    if(x.cancel)return []
    return [{...old,title:x.title,day:x.day,time:x.time,minutes:x.minutes,sequence:x.sequence}]
   })
   return change([...items,...chosen],'Изменений · '+(chosen.length+updates.size))
  })
 }catch(e){toast(e.user||'Не удалось прочитать календарь')}
}
$('#icalfile').onchange=async e=>{
 const f=e.target.files[0];e.target.value=''
 if(!f)return
 if(f.size>1000000)return toast('Выберите файл до 1 МБ')
 importCalendar(await f.text())
}
