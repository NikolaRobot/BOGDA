// The only fields crossing the diary boundary are those in the preview.
async function boardRequest(action,payload){
 let response
 try{
  response=await fetch('/api/'+action,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},
   body:JSON.stringify(payload),signal:AbortSignal.timeout(12000)})
 }catch{fail('Связь прервана. Проверьте доску перед повторной попыткой.')}
 if(response.status===401&&action==='roster')return null
 if(!response.ok)fail(({401:'Войдите в раздел «Вместе» и повторите.',403:'Недостаточно прав.',409:'Изменился аккаунт или состав семьи. Откройте выбор заново.',413:'На доске нет места.'})[response.status]||'Не удалось выполнить действие. Проверьте доску.')
 return response.json()
}

async function handoff(kind){
 const direct=!trial&&!!document.querySelector('meta[name=bogda-family]')
 const items=sorted(db.items.filter(x=>!x.done&&x.kind===kind&&matchesPerson(x)))
 const rows=items.map(x=>({kind,title:(x.title+(kind==='buy'&&x.qty?' — '+x.qty:'')).trim().replace(/\s+/g,' '),day:kind==='task'?x.day:''}))
 const label=kind==='task'?'Дела':'Покупки'
 if(!rows.length)return dialog(label+' для семьи','<p>В этом списке нет открытых записей.</p>')
 const roster=direct?await boardRequest('roster',{}):null
 if(direct&&!roster)return dialog('Вход в семью','<p>Войдите на доску «Вместе» в этом браузере, затем вернитесь в личный план. Ничего ещё не передано.</p><a class="pill" href="/family" target="_blank" rel="noopener">Открыть «Вместе» в новой вкладке</a>')
 const actor=roster?.id
 if(roster?.role==='reader')fail('Читатель может только просматривать доску.')
 const account=roster?.people.find(p=>p.id===actor)
 if(direct&&!account)fail('Обновите страницу и войдите в семью заново.')
 const header=direct?'<p>Вы вошли как <b>'+esc(account.name)+'</b>. Копии увидят все участники доски «Вместе».</p>'+
  select('who','Исполнитель на доске',Object.fromEntries([['','Все'],...roster.people.map(p=>[p.id,p.name])]),''):
  '<p>Выберите строки для копирования. Затем на доске «Вместе» откройте «'+(kind==='buy'?'Купить':'Дела')+'» → «Вставить список».</p>'
 dialog(label+' для семьи',header+'<small>Только показанные строки. Заметки, время, повторы и связи останутся в личном плане. До 50 строк за раз.</small>'+
  '<input type="search" id="pickSearch" aria-label="Отбор записей" placeholder="Найти в списке">'+
  '<div class="handoffList">'+rows.map((r,i)=>'<label class="proposal"><input name="pick'+i+'" type="checkbox" '+(r.title.length>160?'disabled':'')+'><span>'+esc(r.title)+
  '<small>'+esc(r.day?fmt(r.day):'Покупка')+(r.title.length>160?' · сократите до 160 символов':'')+'</small></span></label>').join('')+'</div>',
  direct?'Добавить на доску':'Подготовить текст',async v=>{
   const picked=rows.filter((_,i)=>v['pick'+i])
   if(!picked.length||picked.length>50)fail('Отметьте от 1 до 50 строк.')
   if(!direct){
    if(trial&&kind==='buy'){sandbox.preview=true;drawSandbox()}
    const body=picked.map(x=>(x.day?x.day+' | ':'')+x.title).join('\n')
    return dialog('Список для семьи','<label>Для раздела «'+(kind==='buy'?'Купить':'Дела')+'»<textarea id="shareText" rows="7" readonly>'+esc(body)+'</textarea></label>'+btn('sharecopy','Копировать','primary')+'<p>Вставьте текст в «Вставить список» на семейной доске. Изменения сохраняются только после подтверждения на доске.</p>')
   }
   const result=await boardRequest('batch',{actor,who:v.who,rows:picked})
   dialog('Доска «Вместе»','<p>Добавлено · '+result.count+'<br>Пропущено совпадений · '+result.skipped+'</p><p>Личные записи остались без изменений. Отметки о выполнении ведутся отдельно.</p>'+
    (result.batch?'<small>До закрытия окна можно убрать добавленные записи, которых ещё никто не касался.</small>':'')+btn('family','Открыть доску','pill'),
    result.batch?'Отменить добавление':null,async()=>{
     const r=await boardRequest('withdraw',{actor,batch:result.batch})
     modal.close();toast('Удалено · '+r.removed+'   Сохранено с изменениями · '+r.kept)
    })
  })
 const boxes=[...modal.querySelectorAll('.proposal')]
 $('#pickSearch').onkeydown=e=>{if(e.key==='Enter')e.preventDefault()}
 $('#pickSearch').oninput=e=>{
  const term=e.target.value.trim().toLowerCase()
  boxes.forEach((el,i)=>{el.hidden=!el.querySelector('input').checked&&!rows[i].title.toLowerCase().includes(term)})
 }
 const submit=modal.querySelector('form button.primary'),caption=submit.textContent
 function updateSelection(){
  const n=modal.querySelectorAll('input:checked').length
  submit.disabled=!n||n>50
  submit.textContent=caption+' · '+n
 }
 modal.querySelector('form').onchange=updateSelection
 updateSelection()
}
