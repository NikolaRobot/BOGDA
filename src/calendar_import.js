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
 const events=[];let event=null,skipped=0,depth=0
 const unescape=v=>v.replace(/\\([nN,;\\])/g,(_,ch)=>/[nN]/.test(ch)?' ':ch).trim()
 for(const raw of lines){
 const line=raw.trimEnd()
 if(line==='BEGIN:VEVENT'){event={};depth=0;continue}
 if(!event)continue
 if(line.startsWith('BEGIN:')){depth++;continue}
 if(line==='END:VEVENT'){
 const title=unescape(event.SUMMARY||''),d=event.DTSTART&&parseIcalDate(event.DTSTART.value,event.DTSTART.params)
 if(!d||!title||title.length>300||event.RRULE||event.RDATE||event['RECURRENCE-ID']||event.STATUS==='CANCELLED'){skipped++;event=null;continue}
 let minutes=0
 if(event.DTEND&&d.time){
  const end=parseIcalDate(event.DTEND.value,event.DTEND.params)
  if(end?.time){const n=Math.round((new Date(end.day+'T'+end.time)-new Date(d.day+'T'+d.time))/60000);if(n>0&&n<=480)minutes=n}
 }
 events.push({kind:'event',id:uuid(),title,day:d.day,time:d.time,minutes,area:'family',owner:person})
 event=null;continue
 }
 if(line.startsWith('END:')){depth=Math.max(0,depth-1);continue}
 if(depth)continue
 const ix=line.indexOf(':');if(ix<0)continue
 const key=line.slice(0,ix).split(';')[0].toUpperCase(),value=line.slice(ix+1)
 if(key==='DTSTART'||key==='DTEND')event[key]={value,params:line.slice(0,ix)}
 else if(['SUMMARY','RRULE','RDATE','RECURRENCE-ID','STATUS'].includes(key))event[key]=value
 }
 return {events,skipped}
}
function importCalendar(text){
 if(!db)return toast('Сначала откройте ежедневник')
 try{
  const {events,skipped}=calendarEvents(text)
  const makeKey=x=>[x.title.toLowerCase(),x.day,x.time||'',x.owner||''].join('\0')
  const seen=new Set(db.items.filter(i=>i.kind==='event').map(makeKey))
  const unique=[]
  for(const x of events){const k=makeKey(x);if(!seen.has(k)){unique.push(x);seen.add(k)}}
  if(unique.length>100)fail('Импортируйте не более 100 новых событий за один раз')
  const dup=events.length-unique.length
  dialog('Импорт календаря','<p>Новых событий: '+unique.length+'. Повторов: '+dup+'. Пропущено: '+skipped+'.</p><small>Поддерживаются отдельные события на дату, местное время, UTC и известные часовые пояса. Повторения, отмены и неоднозначные даты/часы пропускаются. Проверьте дата/время перед добавлением.</small>'+
   unique.map((x,i)=>'<label class="importrow"><input type="checkbox" name="item'+i+'" checked><span><strong>'+esc(x.title)+'</strong><small>'+esc(fmt(x.day)+' '+x.time)+'</small></span></label>').join(''), unique.length?'Добавить выбранные':null, v=>{
   const chosen=unique.filter((_,i)=>v['item'+i])
   if(!chosen.length)fail('Выберите хотя бы одно событие')
   const current=new Set(db.items.filter(i=>i.kind==='event').map(makeKey))
   const items=chosen.filter(x=>!current.has(makeKey(x)))
   if(!items.length)fail('Эти события уже есть')
   return change([...db.items,...items],'Добавлено событий — '+items.length)
  })
 }catch(e){toast(e.user||'Не удалось прочитать календарь')}
}
$('#icalfile').onchange=async e=>{
 const f=e.target.files[0];e.target.value=''
 if(!f)return
 if(f.size>1000000)return toast('Выберите файл до 1 МБ')
 importCalendar(await f.text())
}
