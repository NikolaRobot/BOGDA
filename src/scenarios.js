// Each item keeps the same owner, day, repeat rule and completion history across skins.
const skinNames={shtab:'Штаб',project:'Проект',orchestra:'Дирижёр'}
const clusterNames=Object.keys(routines)
const stages={plan:'Бэклог',doing:'В работе',review:'Ревью'}
const wording=k=>skinLabels[k]?.[db.skin]||k
const zoneName=x=>clusterNames.includes(x.cluster)?wording(x.cluster):''
function chooseSkin(){
 dialog('Стиль ежедневника','<p>Один план, три способа видеть свой день. Выбор можно изменить в любой момент.</p>'+
 select('skin','Оформление',{'':'Классический вид',shtab:'Штаб · энергия и прогресс',project:'Проект · доска задач',orchestra:'Дирижёр · ритм и забота'},db.skin||'')+
 select('limit','Фокус на день',{'1':'Одно дело','3':'Три дела','5':'Пять дел'},db.limit||'5')+
 select('capacity','Плановое время на дела',{'0':'Без ограничения','30':'30 минут','60':'1 час','120':'2 часа','240':'4 часа','480':'8 часов'},db.capacity||'0')+
 '<small>Если оценка времени выше выбранного предела, появится подсказка. Дела останутся на своих местах.</small>',
 'Применить',v=>commit({...db,...v}))
}
function routinePicker(){
 dialog(wording('Шаблоны'),select('zone',wording('Кластеры'),Object.fromEntries(clusterNames.map(k=>[k,wording(k)])),clusterNames[0])+
 '<div class="routineList"></div>',null)
 const zone=modal.querySelector('[name=zone]')
 function refill(){
 const n=clusterNames.indexOf(zone.value)
 modal.querySelector('.routineList').innerHTML=routines[zone.value].map((title,i)=>btn('routine:'+(n*10+i),title)).join('')
 }
 zone.onchange=refill
 refill()
}
function fromRoutine(n){
 const cluster=clusterNames[Math.floor(n/10)]
 edit('task',{title:routines[cluster][n%10],cluster,day:today()})
}
function scenarioFields(x){
 return select('cluster',wording('Кластеры'),Object.fromEntries([['','Без раздела'],...clusterNames.map(k=>[k,wording(k)])]),x.cluster||'')+
 '<div class="row">'+select('energy',wording('Силы'),{'':'Не указано',low:'Немного',mid:'Умеренно',high:'Много'},x.energy)+
 select('effort',wording('Когнитивная нагрузка'),{'':'Не указано',low:'Просто',mid:'Средне',high:'Сложно'},x.effort)+'</div>'+
 field('buyAfter','После выполнения добавить в покупки',x.buyAfter||'')+
 '<small>Один товар. Пустое поле отключает правило. Уже запланированный товар не дублируется. Заказ не отправляется.</small>'+
 (x.done?'':select('stage',wording('Статус'),stages,x.stage||'plan'))
}
function dayPanel(todo,done,minutes,percent,waiting){
 const skin=db.skin
 if(!skin)return ''
 const cap=Number(db.capacity)||0,heavy=todo.filter(x=>x.effort==='high').length
 const summary=skin==='shtab'?'Выполнено подходов · '+done.length+'   /   '+(10*done.length)+' XP':
 skin==='project'?'На ревью · '+todo.filter(x=>x.stage==='review').length+'   /   Завершено · '+done.length:
 'Сыграно нот · '+done.length+'   /   Ждут своего вступления · '+waiting.length
 const ownerNames=[...new Set(done.map(x=>x.owner).filter(Boolean))]
 const top='<div class="wrap">'+btn('new:task',wording('Добавить дело'),'primary')+btn('routines',wording('Шаблоны'),'pill')+
 btn('clusters',wording('Кластеры'),'pill')+'</div>'
 const stats='<p>'+summary+'</p><small>'+wording('Нагрузка')+' · '+minutes+' мин по оценкам · сложных дел '+heavy+
 (todo.some(x=>!mins(x))?' · есть дела без оценки':'')+'</small>'+
 (cap&&minutes>cap?'<p class="warn">План превышен на '+durationText(minutes-cap)+'. Выберите дело для переноса или передачи.</p>':'')+
 (ownerNames.length?'<p>Выполнили сегодня · '+esc(ownerNames.join(', '))+'</p>':'')
 let panel=''
 if(skin==='project'){
 panel='<div class="lanes">'+Object.entries({...stages,done:'Готово'}).map(([k,title])=>{
 const cards=k==='done'?done:todo.filter(x=>(x.stage||'plan')===k)
 return '<div><b>'+title+' · '+cards.length+'</b>'+cards.map(x=>btn('edit:'+x.id,x.title+(x.owner?' · '+x.owner:''))).join('')+'</div>'
 }).join('')+'</div>'
 }else if(skin==='orchestra'){
 panel='<div class="score">'+sorted(todo).slice(0,Number(db.limit)||5).map(x=>btn('edit:'+x.id,'♪  '+(x.day<today()?shortDay(x.day)+' · ':'')+(x.time||'Свободно')+' · '+x.title)).join('')+'</div>'
 }else panel='<div class="bar"><span class="ring" style="--percent:'+percent+'%"><b>'+percent+'%</b></span><strong>Осталось подходов · '+todo.length+'</strong></div>'
 return '<section class="dayPanel">'+top+stats+panel+'</section>'
}

function applyPurchase(items,x){
 const title=x.buyAfter?.trim()
 if(!title||items.some(i=>i.kind==='buy'&&!i.done&&i.title.trim().toLowerCase()===title.toLowerCase()))return
 items.push({id:uuid(),kind:'buy',title,owner:'',previous:x.id,generated:true})
}

function clusterReport(){
 const items=db.items.filter(x=>actionable(x)&&matchesPerson(x))
 const since=plus(today(),-6)
 const rows=[...clusterNames,''].map((k,n)=>{
 const group=items.filter(x=>(x.cluster||'')===k)
 const open=group.filter(x=>!x.done)
 const closed=group.filter(x=>x.done&&x.completed>=since&&x.completed<=today())
 const total=closed.reduce((sum,x)=>sum+mins(x),0)
 if(!group.length&&!k)return ''
 return '<details><summary>'+esc(k?wording(k):'Без раздела')+' · '+numTasks(open.length)+'</summary>'+
 '<p>Выполнено за 7 дней · '+closed.length+' · по оценкам '+durationText(total)+'</p>'+
 (k?btn('clusterAdd:'+n,wording('Добавить дело'),'pill'):'')+
 sorted(open).map(x=>btn('edit:'+x.id,shortDay(x.day)+' · '+x.title,'zoneEntry')).join('')+'</details>'
 })
 dialog(wording('Кластеры'),'<p>Открытые дела на все даты и итоги недели. Выберите раздел для подробностей.</p>'+rows.join(''))
}
