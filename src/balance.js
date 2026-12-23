// Offline review uses exactly the same proposal engine as the board.
function balanceDay(){
 const people=db.people.filter(p=>profileOf(p)?.role!=='Ребёнок')
 if(!people.length)return dialog('Семейный день','<p>Добавьте взрослого в разделе «Ещё».</p>')
 const before=db
 dialog('Распределить день','<p>Укажите, сколько минут каждый взрослый согласен выделить на все дела. Ноль означает выходной или смену. Для записей без оценки считаем 30 минут.</p>'+
 field('when','День',today(),'date',true)+people.map((p,i)=>'<label>'+esc(p)+' · минут<input type="number" min="0" max="1440" required name="cap'+i+'" value="0"></label>').join('')+
 '<small>В расчёте участвуют все профили дневника, независимо от фильтра. Не передаём детские записи, встречи и дела, связанные с доской. Пока нет согласия, оставьте дело свободным.</small>','Показать вариант',v=>{
  if(!dateOK(v.when))fail('Проверьте дату.')
  const limits=people.map((person,i)=>({person,budget:+v['cap'+i],capacity:10000,day:v.when})).filter(a=>a.budget)
  if(!limits.length)fail('Укажите доступные минуты хотя бы для одного взрослого.')
  const cards=db.items.filter(x=>actionable(x)&&(x.owner||x.kind==='task'&&!x.boardCard&&!x.child&&!blocked(x)&&!['kids','health','money'].includes(x.area)&&!['Дети','Здоровье','Финансы'].includes(x.cluster))).map(x=>({kind:'task',id:x.id,day:x.day,who:x.owner||'',atTime:x.time||'',minutes:x.minutes||30,done:x.done,title:x.title}))
  const {rows,remaining}=propose(cards,limits,[v.when])
  dialog('План на '+fmt(v.when),'<p>Только в этом дневнике. Отметьте согласованные дела. Уведомления не отправляются.</p>'+
   limits.map(a=>{
    const used=cards.filter(c=>c.who===a.person&&c.day===v.when).reduce((n,c)=>n+c.minutes,0)
    const proposed=rows.filter(r=>r.who===a.person)
    const total=used+proposed.reduce((n,r)=>n+r.cost,0)
    return '<section><strong>'+esc(a.person)+'</strong><p>Уже занято '+used+' мин · с предложениями '+total+' из '+a.budget+' мин</p>'+
     proposed.map(r=>'<label class="proposal"><input type="checkbox" name="agree'+rows.indexOf(r)+'"><span>'+esc(r.title)+'<small>'+r.cost+' мин</small></span></label>').join('')+'</section>'
   }).join('')+'<p>Свободных дел без предложения · '+remaining+'</p>'+btn('balance','Изменить лимиты','pill'),rows.length?'Применить согласованное':null,selected=>{
    if(db!==before)fail('План изменился. Повторите расчёт.')
    const owners=new Map(rows.filter((r,i)=>selected['agree'+i]).map(r=>[r.id,r.who]))
    if(!owners.size)fail('Отметьте согласованные дела.')
    return change(db.items.map(x=>owners.has(x.id)?{...x,owner:owners.get(x.id)}:x),'Распределено · '+owners.size)
   })
 })
}
