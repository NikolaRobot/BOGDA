// Local suggestions only. The preview never edits the diary.
function planRelief(items,who,t,capacity){
 const relevant=x=>!who||!x.owner||x.owner===who
 const work=items.filter(x=>(actionable(x)||x.kind==='kid'&&x.day)&&!x.done&&relevant(x))
 const dates=Array.from({length:6},(_,i)=>plus(t,i+1))
 const days=new Map(dates.map(day=>[day,{day,minutes:0,unknown:false}]))
 const linked=new Set(items.filter(x=>x.after&&!x.done).map(x=>x.after))
 const due=[]
 for(const x of work){
  if(x.day<=t)due.push(x)
  const d=days.get(x.day)
  if(d){d.minutes+=mins(x);if(!mins(x))d.unknown=true}
 }
 const total=due.reduce((n,x)=>n+mins(x),0)
 const flexible=due.filter(x=>x.kind==='task'&&x.day===t&&mins(x)&&!x.time&&!x.priority&&
  (!x.repeat||x.repeat==='0')&&!x.project&&!x.after&&!linked.has(x.id)&&(!x.stage||x.stage==='plan')&&
  !['health','money','kids'].includes(x.area)&&!['Здоровье','Финансы','Дети'].includes(x.cluster))
 const moves=[]
 let excess=total-capacity
 // Prefer the smallest single task that covers the remaining excess.
 const order=flexible.slice().sort((a,b)=>mins(b)-mins(a))
 while(excess>0&&order.length&&moves.length<12){
  const free=Array.from(days.values()).filter(d=>!d.unknown).sort((a,b)=>a.minutes-b.minutes)[0]
  if(!free)break
  let i=order.findIndex(x=>free.minutes+mins(x)<=capacity)
  if(i<0)break
  while(i+1<order.length&&mins(order[i+1])>=excess)i++
  const [x]=order.splice(i,1)
  free.minutes+=mins(x)
  excess-=mins(x)
  moves.push({x,day:free.day})
 }
 return {total,unknown:due.filter(x=>!mins(x)).length,moves,days}
}

function likelyGroceries(items,who,t){
 const history=new Map(),present=new Set()
 for(const x of items){
  if(!['buy','stock'].includes(x.kind))continue
  const key=x.title.toLowerCase().trim().replace(/\s+/g,' ')
  if(!x.done){present.add(key);continue}
  if(x.kind!=='buy'||!x.completed||!dateOK(x.completed)||x.completed>t||who&&x.owner&&x.owner!==who)continue
  if(!history.has(key))history.set(key,{title:x.title,dates:new Set()})
  history.get(key).dates.add(x.completed)
 }
 const result=[]
 for(const [key,h] of history){
  if(present.has(key)||h.dates.size<3)continue
  const [a,b,c]=Array.from(h.dates).sort().slice(-3)
  const gap=(u,v)=>Math.round((date(v)-date(u))/86400000)
  const first=gap(a,b),last=gap(b,c),period=Math.round((first+last)/2)
  if(Math.abs(first-last)>Math.max(1,period*.25)||period>90)continue
  const due=plus(c,period)
  if(due<=plus(t,1)&&gap(due,t)<=period)result.push({title:h.title,due,period,dates:[a,b,c]})
 }
 return result.sort((a,b)=>a.due.localeCompare(b.due)).slice(0,10)
}

function concierge(){
 const before=db,who=person,t=today(),buys=likelyGroceries(db.items,who,t)
 const cap=db.capacity&&db.capacity!=='0'?db.capacity:'60'
 const choices={'15':'15 минут','45':'45 минут','90':'1 ч 30 мин','180':'3 часа','30':'30 минут','60':'1 час','120':'2 часа','240':'4 часа','480':'8 часов'}
 let plan
 dialog('Разгрузить день','<small>Личный план · '+esc(who?who+' и общие дела':'Вся семья')+'</small>'+
  select('budget','Сколько времени оставить на дела в день?',choices,cap)+
  '<div id="relief"></div><div id="supplies"></div><p class="sub">Оценки взяты из ежедневника. Лимит действует только в этом окне. Заказы и сообщения не отправляются.</p>',
  'Применить выбранное',v=>{
   if(db!==before||t!==today()||person!==who)fail('План изменился. Откройте помощника заново.')
   const selected=new Map(plan.moves.filter((_,i)=>v['move'+i]).map(m=>[m.x.id,m.day]))
   const add=buys.filter((_,i)=>v['buy'+i]).map(b=>({id:uuid(),kind:'buy',title:b.title,owner:who}))
   if(!selected.size&&!add.length)fail('Отметьте хотя бы одно предложение.')
   const next=before.items.map(x=>selected.has(x.id)?{...x,day:selected.get(x.id),edited:true}:x)
   return change([...next,...add],'Перенесено · '+selected.size+'   Покупок добавлено · '+add.length)
  })
 const form=modal.querySelector('form'),budget=form.elements.budget,apply=form.querySelector('button.primary')
 const option=(id,title,detail,checked)=>'<label class="proposal"><input type="checkbox" name="'+id+'" '+(checked?'checked':'')+'><span>'+esc(title)+'<small>'+esc(detail)+'</small></span></label>'
 if(buys.length)$('#supplies').innerHTML='<h3>Проверить запасы</h3><small>По трём прошлым покупкам. Отметьте, что добавить в список.</small>'+
  buys.map((b,i)=>option('buy'+i,b.title,'Интервал '+b.period+' дн. · '+b.dates.map(d=>fmt(d,{day:'numeric',month:'short'})).join(', '),false)).join('')
 function update(){
  const chosen=plan.moves.filter((_,i)=>form.elements['move'+i].checked)
  const left=plan.total-chosen.reduce((n,m)=>n+mins(m.x),0)
  const count=chosen.length+buys.filter((_,i)=>form.elements['buy'+i].checked).length
  $('#reliefTotal').textContent=plan.total+' → '+left+' мин'
  $('#reliefNote').textContent=(left>+budget.value?'Сверх лимита ещё '+(left-budget.value)+' мин.':'По оценкам укладываетесь в лимит.')+
   (plan.unknown?' Без оценки · '+plan.unknown+'.':'')
  apply.disabled=!count
  apply.textContent=count?'Применить выбранное · '+count:'Нет выбранных изменений'
 }
 function preview(){
  plan=planRelief(before.items,who,t,+budget.value)
  $('#relief').innerHTML='<div class="reliefStats" aria-live="polite"><small>Сегодня и просроченные дела, включая ожидающие</small><strong id="reliefTotal"></strong><span id="reliefNote"></span></div>'+
   (plan.moves.length?'<h3>Можно перенести</h3>'+plan.moves.map(({x,day},i)=>option('move'+i,x.title,
    (x.owner||'Общее дело')+' · '+mins(x)+' мин → '+fmt(day,{weekday:'short',day:'numeric',month:'long'}),true)).join(''):
    plan.total>+budget.value?'<p>Подходящих переносов на ближайшие шесть дней нет.</p>':'')+
   '<small>Предлагаю менее загруженные дни по оценкам времени. Встречи, важные дела, повторы и связанные шаги сохранят свои даты. При смене лимита переносы пересчитываются.</small>'
  update()
 }
 form.onchange=e=>e.target===budget?preview():update()
 preview()
}
