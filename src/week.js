// Compare local calendar minutes, including spans that extend past midnight.
function intervalOf(x){
 const [from,to]=spanOf(x)
 const base=Date.parse(x.day)/60000
 return [base+from,base+to]
}
function weekClashes(items,start,limit=20){
 const begin=Date.parse(start)/60000,end=begin+7*1440
 const fromDay=plus(start,-1),until=plus(start,7)
 const events=items.filter(x=>x.day&&x.time&&!x.done&&(actionable(x)||x.kind==='kid')&&x.day>=fromDay&&x.day<until)
  .map(x=>({x,span:intervalOf(x)})).sort((a,b)=>a.span[0]-b.span[0])
 const found=[]
 const latest=new Map()
 let all,shared
 for(const {x,span} of events){
  const candidate=x.owner?latest.get(x.owner):all
  const previous=shared&&(!candidate||shared.end>candidate.end)?shared:candidate
  if(previous&&previous.end>Math.max(begin,span[0])&&span[0]<end){
   found.push([previous.x,x])
   if(found.length>=limit)break
  }
  const current={end:span[1],x}
  if(!all||current.end>all.end)all=current
  if(!x.owner&&(!shared||current.end>shared.end))shared=current
  if(!latest.has(x.owner)||current.end>latest.get(x.owner).end)latest.set(x.owner,current)
 }
 return found
}
function checkWeek(items,t){
 const days=Array.from({length:7},(_,i)=>({day:plus(t,i),minutes:0,unknown:0,entries:[]}))
 const index=new Map(days.map(d=>[d.day,d]))
 for(const x of items){
  const d=index.get(x.day)
  if(!d||x.done||!actionable(x)&&x.kind!=='kid')continue
  d.entries.push(x)
  d.minutes+=mins(x)
  if(!mins(x))d.unknown++
 }
 return {days,conflicts:weekClashes(items,t)}
}
function weekSummary(items,t){
 const {days,conflicts}=checkWeek(items,t)
 const total=days.reduce((n,d)=>n+d.minutes,0)
 const peak=Math.max(...days.map(d=>d.minutes),1)
 const cap=Number(db.capacity||0)
 const warnings=days.filter(d=>cap&&d.minutes>cap)
 const alert=conflicts.length?'Есть пересечения':warnings.length?'Выше лимита · '+warnings.length:'Проверить план'
 return '<section class="horizon"><div class="bar"><div><small>Ближайшие 7 дней</small><h2>'+ (total?durationText(total)+' по оценкам':'План на неделю')+'</h2></div>'+
 btn('auditWeek',alert,'pill'+(conflicts.length||warnings.length?' warn':''))+'</div><div class="daysChart">'+days.map((d,i)=>{
 const title=fmt(d.day,{weekday:'long',day:'numeric',month:'long'})+', '+numTasks(d.entries.length)+', '+d.minutes+' мин, без оценки '+d.unknown
 return '<button type="button" data-act="dayReview:'+d.day+'" aria-label="'+esc(title)+'" class="'+(i===0?'now ':'')+(warnings.includes(d)?'over':'')+'"><small>'+fmt(d.day,{weekday:'short'})+' '+Number(d.day.slice(-2))+'</small><span class="column"><i style="height:'+Math.round(100*d.minutes/peak)+'%"></i></span><b>'+(d.minutes||'–')+(d.unknown?'*':'')+'</b></button>'
 }).join('')+'</div><small>Минуты в день'+(days.some(d=>d.unknown)?' · * есть записи без оценки':'')+'</small><div class="wrap">'+btn('ritual','Настроить ритуал','pill')+btn('school','Из сообщения','pill')+'</div></section>'
}
function dayReview(d){
 const all=sorted(db.items.filter(x=>matchesPerson(x)&&x.day===d&&!x.done&&(actionable(x)||x.kind==='kid')))
 dialog(fmt(d,{weekday:'long',day:'numeric',month:'long'}),(all.length?all.map(miniItem).join(''):'<p>На эту дату пока нет записей.</p>')+btn('plan:'+d,'Добавить событие','pill'))
}
function auditWeek(){
 const items=db.items.filter(matchesPerson),{days,conflicts}=checkWeek(items,today())
 const over=days.filter(d=>+db.capacity&&d.minutes>+db.capacity)
 const missed=days.reduce((n,d)=>n+d.unknown,0)
 dialog('Проверка недели','<p>План · '+esc(person||'Вся семья')+'</p>'+
 (conflicts.length?'<h3>Пересечения</h3><small>Откройте запись, чтобы изменить время. Проверены общие дела и дела одного человека. Для записи без длительности отведено 30 минут.</small>'+
 conflicts.map(pair=>'<section class="overlap">'+pair.map(miniItem).join('')+'</section>').join('')+
 (conflicts.length===20?'<p>Показаны первые 20 предупреждений.</p>':''):'<p>Среди записей с указанным временем пересечений не найдено.</p>')+
 (over.length?'<h3>Выше дневного лимита</h3>'+over.map(d=>btn('dayReview:'+d.day,shortDay(d.day)+' · сверх плана '+durationText(d.minutes-db.capacity),'zoneEntry')).join(''):'')+
 (missed?'<p>Записей без оценки длительности · '+missed+'. Их время в сумму не включено.</p>':'')+
 '<div class="wrap">'+btn('relief','Разгрузить день','pill')+btn('styles','Дневной лимит')+'</div>')
}
const rituals=[
 ['Собраться в школу','Дети','work',[['Сверить расписание',5],['Собрать рюкзак',10],['Подготовить форму',5]]],
 ['Закончить день','Дом','1',[['Освободить кухонный стол',10],['Подготовить одежду на завтра',5],['Оставить время для отдыха',15]]],
 ['Подготовить неделю','Организация','7',[['Сверить семейный календарь',10],['Проверить запасы',10],['Согласовать меню и покупки',15]]],
 ['Перед сменой','Организация','1',[['Собрать еду и воду',10],['Проверить рабочую одежду',5],['Подготовить ключи и документы',5]]]
]
function ritualSetup(){
 dialog('Семейный ритуал',select('routine','Сценарий',Object.fromEntries(rituals.map((r,i)=>[i,r[0]])),'0')+
  field('first','Начало',today(),'date',true)+select('cycle','Повтор',{1:'Каждый день',7:'Раз в неделю',work:'По будням'},'work')+
  select('responsible','Исполнитель',Object.fromEntries([['','Все'],...db.people.map(p=>[p,p])]),person)+
  '<div id="steps"></div><small>Каждый шаг повторится после выполнения. Открытые повторы с тем же названием у выбранного исполнителя будут пропущены.</small>',
  'Добавить в план',v=>{
   if(!dateOK(v.first))fail('Проверьте дату')
   let day=v.first
   if(v.cycle==='work')while([0,6].includes(date(day).getDay()))day=plus(day,1)
   const [,cluster,,steps]=rituals[v.routine],add=[]
   for(const [i,[title,minutes]] of steps.entries()){
    if(!v['step'+i]||db.items.some(x=>!x.done&&x.kind==='task'&&x.title===title&&(x.owner||'')===v.responsible&&repeatLabel[x.repeat]))continue
    add.push({id:uuid(),kind:'task',title,minutes,day,cluster,owner:v.responsible,repeat:v.cycle})
   }
   if(!add.length)fail('Выберите новые шаги. Возможно, они уже есть в плане.')
   if(person&&person!==v.responsible)person=''
   return change([...db.items,...add],'Шагов добавлено · '+add.length)
  })
 const el=modal.querySelector('[name=routine]')
 el.onchange=()=>{
  const [,,cycle,steps]=rituals[el.value]
  modal.querySelector('[name=cycle]').value=cycle
  $('#steps').innerHTML=steps.map(([title,n],i)=>'<label class="proposal"><input type="checkbox" name="step'+i+'" checked><span>'+esc(title)+'<small>'+n+' мин</small></span></label>').join('')
 }
 el.onchange()
}
