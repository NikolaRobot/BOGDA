"""Local-only scheduling and supply suggestions."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('BROWSER') or None,args=['--no-sandbox'])
 p=b.new_page(viewport={'width':360,'height':810})
 errors=[]
 p.on('pageerror',lambda error:errors.append(str(error)))
 p.set_default_timeout(4000)
 p.goto((root/'START.html').as_uri())
 def act(a):p.locator('[data-act="'+a+'"]:visible').first.click()
 act('demo')
 original=p.evaluate('db')
 act('relief')
 assert p.locator('#reliefTotal').inner_text()=='105 → 80 мин'
 assert not p.is_checked('[name=buy0]')
 for w in (320,390,1366):
  p.set_viewport_size({'width':w,'height':820})
  assert p.evaluate('modal.scrollWidth<=modal.clientWidth && document.documentElement.scrollWidth<=innerWidth')
 p.uncheck('[name=move0]')
 assert p.is_disabled('dialog button.primary')
 p.check('[name=buy0]')
 p.select_option('[name=budget]','120')
 assert p.is_checked('[name=buy0]') and not p.locator('[name=move0]').count()
 act('close')
 assert p.evaluate('db')==original
 act('relief')
 p.check('[name=buy0]')
 p.click('dialog button.primary')
 p.wait_for_selector('[data-act=undo]')
 assert p.evaluate("""db.items.find(x=>x.title==='Разобрать полку').day===plus(today(),4)
 &&db.items.at(-1).title==='Овсяные хлопья'&&!db.items.at(-1).done""")
 act('undo')
 assert p.evaluate('db')==original
 assert p.evaluate("""()=>{
 const t='2026-12-30',x={kind:'task',id:uuid(),day:t,minutes:40}
 const locked=[{priority:true},{repeat:'7'},{kind:'event'},{time:'09:30'},{area:'health'},{cluster:'Дети'},{stage:'review'},{project:uuid()},{after:uuid()},{day:plus(t,-1)}]
 const items=locked.map(v=>({...x,id:uuid(),...v}))
 const busy={...x,id:uuid(),day:plus(t,1),minutes:0}
 const a=planRelief([...items,x,busy],'',t,60)
 const dependent={...x,after:x.id,id:uuid()}
 if(a.moves.length!==1||a.moves[0].day!=='2027-01-01'||a.moves[0].x!==x)return false
 if(planRelief([...items,x,dependent],'',t,60).moves.length)return false
 if(planRelief([...items,{...x,owner:'Лена'}],'Я',t,60).moves.length)return false
 const h=[-21,-14,-7].map(n=>({kind:'buy',title:'Хлеб',completed:plus(t,n),done:true}))
 return likelyGroceries(h,'',t).length===1&&
 !likelyGroceries([...h,{kind:'stock',title:' хлеб '}],'',t).length&&
 !likelyGroceries([h[0],h[0],h[2]],'',t).length&&
 !likelyGroceries([{...h[0],completed:plus(t,-40)},h[1],h[2]],'',t).length
 }""")
 p.reload()
 p.fill('#pass','concierge-26');p.fill('#again','concierge-26');p.click('#login button')
 p.wait_for_selector('nav button')
 p.evaluate("""async()=>{const x={id:uuid(),kind:'task',title:'Протереть полку',day:today(),minutes:25}
 await commit({...db,items:[x]})}""")
 act('relief')
 p.select_option('[name=budget]','15')
 assert not p.locator('[name=move0]').count()
 p.click('dialog [data-act=close]')
 p.evaluate("""async()=>{await commit({...db,items:[...db.items,{id:uuid(),kind:'event',title:'Встреча',day:today(),minutes:50}]})}""")
 act('relief')
 p.click('dialog button.primary')
 p.wait_for_selector('[data-act=undo]')
 p.reload()
 p.fill('#pass','concierge-26');p.click('#login button')
 p.wait_for_selector('nav button')
 assert p.evaluate('db.items[0].day===plus(today(),1)&&db.items[1].day===today()')
 assert not errors,errors
 print('PASS preview, constraints, calendar rollover, groceries, selection, undo, 320/390/1366')
 b.close()
