// All suggestions are local. Only the checked, reviewed rows reach the diary.
const quickNorm=s=>String(s).toLowerCase().replaceAll('ё','е').trim().replace(/\s+/g,' ')
const iconsForTitle=[['⭐','Важно'],['📞','Звонок'],['🏠','Дом'],['🎒','Школа'],['🛒','Покупки'],['⚽','Спорт'],['🎁','Подарок'],['❤️','Семья']]
function insertAt(input,text){
 const start=input.selectionStart,end=input.selectionEnd
 const left=input.value.slice(0,start),right=input.value.slice(end)
 const value=(left&&!/\s$/.test(left)?' ':'')+text+(!right||!/^\s/.test(right)?' ':'')
 if(left.length+value.length+right.length>input.maxLength)return error('Недостаточно места для вставки')
 input.setRangeText(value,start,end,'end')
 input.focus()
 input.dispatchEvent(new Event('input',{bubbles:true}))
}
function shortcuts(input,options){
 const bar=document.createElement('div')
 bar.className='quickChips'
 input.closest('label').after(bar)
 for(const [label,action] of options){
  const b=document.createElement('button')
  b.type='button';b.className='pill';b.textContent=label
  b.onclick=()=>typeof action==='function'?action():insertAt(input,action)
  bar.append(b)
 }
 return bar
}
function smartEdit(){
 const fields=modal.querySelector('form').elements
 const title=fields.namedItem('title'),when=fields.namedItem('day')
 const bar=shortcuts(title,[])
 for(const [emoji,meaning] of iconsForTitle){
  const b=document.createElement('button')
  b.type='button';b.textContent=emoji;b.title=meaning;b.setAttribute('aria-label','Вставить значок · '+meaning)
  b.onclick=()=>insertAt(title,emoji)
  bar.append(b)
 }
 if(when){
  const items=[['Сегодня',0],['Завтра',1],['Через неделю',7]]
  const choose=n=>{when.value=plus(today(),n);when.dispatchEvent(new Event('input',{bubbles:true}))}
  const dates=shortcuts(when,items.map(([label,n])=>[label,()=>choose(n)]))
  const update=()=>items.forEach(([,n],i)=>dates.children[i].setAttribute('aria-pressed',String(when.value===plus(today(),n))))
  when.addEventListener('input',update);update()
 }
}
function quickDraft(text){
 const lines=text.split(/[;\n]/).map(s=>s.trim().replace(/^(?:[-•]|\d+[.)])\s+/,'')).filter(Boolean)
 return lines.flatMap(line=>{
  let owner=person
  const name=db.people.slice().sort((a,b)=>b.length-a.length).find(n=>{
   const prefix='@'+n.toLowerCase()
   return line.toLowerCase().startsWith(prefix)&&/^[\s,:]/.test(line.slice(prefix.length))
  })
  if(name){owner=name;line=line.slice(name.length+1).replace(/^[\s,:]+/,'')}
  if(/(?:^|\s)(?:(?:2[4-9]|[3-9]\d):[0-9]{2}|\d{1,2}:[6-9]\d)(?=\s|,|$)/.test(line))fail('Проверьте время. Пример — 18:30.')
  const untimedBuy=/^(?:купить|покупки|🛒)[:\s]+/i.test(line)&&
   !/(?:^|\s)(?:в\s+\d|\d{1,2}:\d{2}|завтра|сегодня|послезавтра|через\s+\d|\d{1,2}\.\d{1,2}(?=\s|$)|(?:во?\s+)?(?:понедельник|вторник|среду|четверг|пятницу|субботу|воскресенье))/i.test(line)&&
   !/\sи\s+(?:записать|забрать|сделать|позвонить|оплатить|заказать|сходить|проверить|отвезти|заплатить)\s/i.test(line)
  if(untimedBuy){
   const products=line.replace(/^(?:купить|покупки|🛒)[:\s]+/i,'').split(/(?<!\d),|,(?!\d)/).map(x=>x.trim()).filter(Boolean)
   if(!products.length)fail('Укажите, что купить.')
   return products.map(s=>{
    const match=s.match(/^(.+?)\s+(\d+(?:[.,]\d+)?\s*(?:г|кг|шт|мл|л|уп|пачки|упаковки)\.?)$/i)
    return {kind:'buy',id:uuid(),title:match?match[1]:s,qty:match?match[2]:'',owner,day:today(),time:''}
   })
  }
  const rows=parse(line)
  if(!rows.length)fail('Добавьте название к каждой дате или времени.')
  return rows.map(x=>{
   const event=/^(?:встреча|приём|прием|собрание|тренировка|урок|концерт|плавание|📅)(?=\s|,|$)/i.test(x.title)
   return {...x,kind:event?'event':'task',owner}
  })
 })
}
function capture(){
 dialog('Быстрая запись','<label>Одно или несколько дел<textarea required name="text" id="phrase" rows="4" maxlength="900" placeholder="Завтра в 15:00 тренировка&#10;Купить молоко 1 л, хлеб"></textarea></label>'+
 '<small>Одна запись на строку. В списке «Купить» разделяйте продукты запятыми. Для назначения начните строку с @имени.</small>'+
 '<p id="quickCount" role="status"></p>'+btn('voice','Диктовать','pill')+'<p class="sub">Можно написать «Через 2 дня в 7 вечера» или «25.12 в 18:30». Распознавание речи может отправить звук сервису браузера.</p>','Проверить',v=>{
 const a=quickDraft(v.text)
 if(!a.length||a.length>20||a.some(x=>x.title.length>300))fail('Введите от 1 до 20 записей, название до 300 символов.')
 reviewQuick(a)
 })
 const input=$('#phrase')
 function newLine(s){
  if(input.value.length+s.length+2>input.maxLength)return error('Недостаточно места для вставки')
  input.value+=(input.value&&!input.value.endsWith('\n')?'\n':'')+s+' '
  input.focus();input.dispatchEvent(new Event('input',{bubbles:true}))
 }
 shortcuts(input,[['Завтра','Завтра'],['Вечером','в 19:00'],['🛒 Купить',()=>newLine('Купить')],['📅 Встреча',()=>newLine('Встреча')],['📞 Звонок','Позвонить'],
  ...db.people.slice(0,5).map(n=>['@'+n,()=>{
   const start=input.value.lastIndexOf('\n',input.selectionStart-1)+1
   input.setSelectionRange(start,start);insertAt(input,'@'+n)
  }])])
 input.addEventListener('input',()=>{
  const count=$('#quickCount')
  try{
   const a=quickDraft(input.value)
   count.textContent=a.length?['task','event','buy'].map(k=>[k,a.filter(i=>i.kind===k).length]).filter(([,n])=>n).map(([k,n])=>({task:'Дела',event:'Календарь',buy:'Покупки'}[k])+' · '+n).join('   '):''
  }catch(e){count.textContent=e.user||''}
 })
}
function reviewQuick(a){
 const people=Object.fromEntries([['','Все'],...db.people.map(n=>[n,n])])
 const suffix=i=>i||''
 dialog('Проверьте записи',a.map((x,i)=>'<section class="preview quickPreview"><label class="proposal"><input name="include'+i+'" type="checkbox" checked><span>Добавить запись '+(i+1)+'</span></label><fieldset>'+
 select('kind'+i,'Куда добавить',{task:'Задачи',event:'Календарь',buy:'Список покупок'},x.kind)+
 field('title'+i,'Название',x.title,'text',true)+field('qty'+i,'Количество',x.qty)+
 '<div class="row">'+field('day'+suffix(i),'Дата',x.day,'date',true)+field('time'+suffix(i),'Время',x.time,'time')+'</div>'+
 select('owner'+i,'Кто делает',people,x.owner)+'</fieldset><small class="quickNote"></small></section>').join('')+
 '<p role="status" id="quickSummary"></p>','Добавить',()=>{
 const rows=inspect()
 if(!rows.length)fail('Нет новых записей. Проверьте названия и выбор.')
 if(person&&rows.some(x=>x.owner&&x.owner!==person))person=''
 return change([...db.items,...rows],'Добавлено записей — '+rows.length)
 })
 const form=modal.querySelector('form'),fields=form.elements,sections=[...form.querySelectorAll('.quickPreview')]
 const key=x=>JSON.stringify([x.kind,quickNorm(x.title),x.owner||'',x.day||'',x.time||'',quickNorm(x.qty||'')])
 const existing=new Set(db.items.filter(x=>!x.done).map(key))
 function inspect(){
  const rows=[],seen=new Set(existing)
  sections.forEach((section,i)=>{
   const checked=fields['include'+i].checked,kind=fields['kind'+i].value,buy=kind==='buy'
   section.querySelector('fieldset').disabled=!checked
   const dateRow=section.querySelector('.row'),qty=fields['qty'+i]
   dateRow.hidden=buy
   dateRow.querySelectorAll('input').forEach(n=>n.disabled=buy)
   qty.closest('label').hidden=qty.disabled=!buy
   const note=section.querySelector('.quickNote')
   note.textContent=''
   if(!checked)return
   const title=fields['title'+i].value.trim()
   if(!title){note.textContent='Укажите название';return}
   const x={id:a[i].id,kind,title,owner:fields['owner'+i].value}
   if(buy)x.qty=qty.value.trim()
   else {x.day=fields['day'+suffix(i)].value;x.time=fields['time'+suffix(i)].value}
   if(seen.has(key(x))){note.textContent='Уже есть · пропустим';return}
   if(!buy&&x.time&&dateOK(x.day)){
    const clash=[...rows,...db.items].find(y=>!y.done&&(actionable(y)||y.kind==='kid')&&overlaps(x,y))
    if(clash)note.textContent='Совпадает по времени · '+clash.title
   }
   seen.add(key(x));rows.push(x)
  })
  $('#quickSummary').textContent='Новых записей · '+rows.length
  return rows
 }
 form.addEventListener('input',inspect)
 inspect()
}
