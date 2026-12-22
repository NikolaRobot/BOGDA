// Strict date + time extraction. A missing date must be confirmed explicitly.
function messageLine(raw,t=today()){
 let s=raw.trim().replace(/^[-•]\s*/,'')
 const dates=s.match(/(?<!\d)\d{1,2}\.\d{1,2}(?:\.\d{4})?(?![.\d])/g)||[]
 const times=s.match(/(?<!\d)\d{1,2}:\d{2}(?!\d)/g)||[]
 const relative=s.match(/(?:^|\s)(послезавтра|завтра|сегодня)(?=\s|,|$)/i)
 if(dates.length+Number(!!relative)>1||times.length>2)fail('В каждой строке оставьте одну дату и один интервал.')
 let day='',time='',minutes=0
 if(relative){
  day=plus(t,['сегодня','завтра','послезавтра'].indexOf(relative[1].toLowerCase()))
  s=s.replace(relative[0],' ')
 }
 if(dates.length){
  const [dd,mm,year]=dates[0].split('.')
  const tail='-'+pad(mm)+'-'+pad(dd)
  let y=year||t.slice(0,4)
  if(!year&&y+tail<t)y=String(+y+1)
  day=y+tail
  if(!dateOK(day))fail('Проверьте дату '+dates[0])
  s=s.replace(dates[0],' ')
 }
 if(times.length){
  const toMinutes=v=>{
   const [h,m]=v.split(':').map(Number)
   if(h>23||m>59)fail('Проверьте время '+v)
   return h*60+m
  }
  const from=toMinutes(times[0])
  time=pad(Math.floor(from/60))+':'+pad(from%60)
  if(times.length===2){
   const range=s.match(/(?:^|\s)(?:с\s+)?\d{1,2}:\d{2}\s*(?:[-–—]|до)\s*\d{1,2}:\d{2}/i)
   if(!range)fail('Укажите время через тире, например 16:00–17:30.')
   minutes=toMinutes(times[1])-from
   if(minutes<1||minutes>480)fail('Допустим один интервал до 8 часов в пределах дня.')
   s=s.replace(range[0],' ')
  }else s=s.replace(/(?:^|\s)в\s+(?=\d{1,2}:\d{2})/i,' ').replace(times[0],' ')
 }
 const title=s.replace(/\s+/g,' ').replace(/^[,.:\s–—-]+|[,\s–—-]+$/g,'')
 if(!title||title.length>300)fail('Добавьте название длиной до 300 символов к каждой строке.')
 return {kind:'event',title,day,time,minutes}
}
function messageImport(){
 dialog('Из сообщения','<p>Вставьте расписание из чата. Одно событие на строку. Обработка происходит на устройстве.</p><label>Текст сообщения<textarea required rows="6" name="text" id="messageDraft" maxlength="4000" placeholder="Завтра 16:00–17:00 Плавание&#10;25.12 в 18:30 Родительское собрание"></textarea></label><small>Поддерживаются ДД.ММ, ДД.ММ.ГГГГ, сегодня, завтра и послезавтра. Без года выбирается ближайшая дата. Проверьте результат перед добавлением.</small>',
 'Разобрать',v=>{
 const lines=v.text.split(/\n/).map(s=>s.trim()).filter(Boolean)
 if(!lines.length||lines.length>20)fail('Введите от 1 до 20 строк.')
 const rows=lines.map(s=>messageLine(s))
 const owners=Object.fromEntries([['','Все'],...db.people.map(p=>[p,p])])
 dialog('Проверить расписание',rows.map((x,i)=>'<section class="preview"><label class="proposal"><input name="include'+i+'" type="checkbox" checked><span>В календарь · '+(i+1)+'</span></label>'+
 '<fieldset style="border:0;padding:0;min-width:0">'+field('title'+i,'Название',x.title,'text',true)+
 '<div class="row">'+field('day'+i,'Дата',x.day,'date',true)+field('time'+i,'Начало',x.time,'time')+'</div>'+
 '<div class="row"><label>Минуты<input type="number" name="mins'+i+'" value="'+(x.minutes||'')+'" min="1" max="480" placeholder="Без оценки"></label>'+
 select('owner'+i,'Участник',owners,person)+'</div></fieldset><small class="rowNote"></small></section>').join('')+
 '<p role="status" id="messageCount"></p><small>При поиске пересечений для записей без длительности учитывается 30 минут. Совпадения по названию, дате, времени и человеку пропускаются.</small>',
 'Добавить в календарь',()=>{
 const {items,warnings}=inspect()
 if([...form.querySelectorAll('fieldset:not(:disabled) input[name^=title]')].some(x=>!x.value.trim()))fail('Проверьте названия выбранных событий.')
 if(!items.length)fail('Выберите хотя бы одну новую запись.')
 if(warnings&&!confirm('Обнаружены пересечения. Добавить события с указанным временем?'))return
 if(person&&items.some(x=>x.owner&&x.owner!==person))person=''
 return change([...db.items,...items.map(x=>({...x,id:uuid()}))],'В календарь добавлено · '+items.length)
 })
 const form=modal.querySelector('form'),sections=[...form.querySelectorAll('section.preview')]
 const key=x=>JSON.stringify([x.title.trim().toLowerCase(),x.day,x.time||'',x.owner||''])
 const existing=db.items.filter(x=>!x.done&&(actionable(x)||x.kind==='kid'))
 function inspect(){
  const data=Object.fromEntries(new FormData(form)),seen=new Set(existing.map(key)),items=[]
  let warnings=0
  sections.forEach((section,i)=>{
   const note=section.querySelector('.rowNote')
   note.textContent=''
   if(!data['include'+i])return
   const x={kind:'event',title:data['title'+i].trim(),day:data['day'+i],time:data['time'+i],minutes:Number(data['mins'+i]||0),owner:data['owner'+i]}
   if(!x.title||!dateOK(x.day)){note.textContent='Уточните название и дату';return}
   if(seen.has(key(x))){note.textContent='Уже есть · пропустим';return}
   const clash=existing.concat(items).find(y=>overlaps(x,y))
   if(clash){warnings++;note.textContent='Пересечение · '+clash.title}
   items.push(x);seen.add(key(x))
  })
  $('#messageCount').textContent='Новых событий · '+items.length+'   Пересечений · '+warnings
  return {items,warnings}
 }
 form.addEventListener('input',()=>{
  sections.forEach(s=>s.querySelector('fieldset').disabled=!s.querySelector('input[type=checkbox]').checked)
  inspect()
 })
 inspect()
 })
}
