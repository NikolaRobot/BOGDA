"""BOGDA 23 daily scenarios on fictional data."""
import os,shutil
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('BROWSER') or shutil.which('chromium') or None,args=['--no-sandbox'])
 p=b.new_page()
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.add_init_script((root/'node_modules/axe-core/axe.min.js').read_text())
 p.set_default_timeout(3800)
 p.goto((root/'START.html').as_uri())
 def act(a):p.locator('[data-act="'+a+'"]:visible').first.click()
 def audit():
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),p.viewport_size
  v=p.evaluate("""async()=> (await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}})).violations.map(x=>[x.id,x.nodes.map(y=>y.target)])""")
  assert not v,v
 act('demo')
 assert p.evaluate('trial&&valid(db)&&!localStorage.getItem(slot)')
 for w in [320,390,1366]:
  p.set_viewport_size({'width':w,'height':844})
  audit()
 p.keyboard.press('Control+k')
 p.fill('#finder','саша плаван')
 assert p.locator('#hits button').count()==1
 act('close')
 p.locator('article .tick').first.click()
 assert p.evaluate('!blocked(db.items[3])')
 act('undo')
 assert p.evaluate('blocked(db.items[3])')
 p.locator('.weekstrip button').nth(1).click()
 assert p.locator('.dayblock').count()==7
 audit()
 act('shift:7')
 p.locator('.dayblock button[data-act^="plan:"]').first.click()
 assert p.input_value('[name=day]')==p.evaluate('plus(today(),7)')
 p.fill('[name=title]','Проверка')
 p.once('dialog',lambda d:d.dismiss());act('close')
 assert p.is_visible('dialog')
 p.once('dialog',lambda d:d.accept());p.keyboard.press('Escape')
 act('page:3');p.fill('#groceries input','Мёд');p.press('#groceries input','Enter')
 act('find');p.fill('#finder','мед')
 assert p.inner_text('#hits').startswith('Мёд')
 act('close');act('undo')
 assert p.evaluate("!db.items.some(i=>i.title==='Мёд')")
 assert p.evaluate("""()=>{
 const x={day:'2027-01-31',repeat:'month',id:uuid(),kind:'task'}
 const y=toggle([x],x,x.day)[1]
 return y.day==='2027-02-28'&&nextDate(y,y.day)==='2027-03-31'&&nextDate({day:'2024-02-29',repeat:'year'},'2027-05-02')==='2028-02-29'&&nextDate({day:'2026-12-25',repeat:'work'},'2026-12-25')==='2026-12-28'
 }""")
 assert p.evaluate("""()=>{
 const a=parse('Через 2 дня в 7 вечера проверить билеты','2026-12-30')[0],c=parse('01.01 в 9 позвонить','2026-12-30')[0]
 return a.title==='проверить билеты'&&a.time==='19:00'&&c.time==='09:00'&&a.day==='2027-01-01'&&c.day===a.day
 }""")
 assert p.evaluate("""()=>{const a=Array.from({length:10000},(_,i)=>({id:'x'+i,kind:'task',after:i<9999?'x'+(i+1):''}));if(!canChain(a))return false;a[9999].after='x0';return !canChain(a)}""")
 p.reload()
 assert p.is_visible('#again') and p.evaluate('!localStorage.getItem(slot)')
 for s in ['#pass','#again']:p.fill(s,'fictional-data')
 p.click('#login button');p.wait_for_selector('nav button')
 p.evaluate('async()=>await change(parse("Купить чай"),"OK")')
 act('undo');p.wait_for_selector('main article',state='detached')
 assert p.evaluate('async()=>db.items.length===0&&!!saved')
 p.reload();p.fill('#pass','fictional-data');p.click('#login button');p.wait_for_selector('nav button')
 assert p.evaluate('db.items.length===0&&!trial')
 assert not errors,errors
 print('Demo, accessibility, week view, draft protection, search, groceries, dates, 10k chain, persisted undo OK')
 b.close()
