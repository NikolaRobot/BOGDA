"""BOGDA project, metrics, large type and connection journeys."""
from pathlib import Path
import os,shutil
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('BROWSER') or shutil.which('chromium') or None,args=['--no-sandbox'])
 ctx=b.new_context(viewport={'width':390,'height':844})
 p=ctx.new_page();p.set_default_timeout(5000)
 errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda d:d.accept())
 p.add_init_script((root/'node_modules/axe-core/axe.min.js').read_text())
 p.goto((root/'START.html').as_uri())
 def act(a):
  loc=p.locator('[data-act="'+a+'"]').first
  if not loc.count() and a in ['page:4','page:6','page:7','page:8']:act('page:5')
  p.locator('[data-act="'+a+'"]').first.click()
 def form(k,v):p.fill('dialog [name="'+k+'"]',v)
 def submit(wait=True):
  p.locator('dialog form button:not([type])').click()
  if wait:p.wait_for_selector('dialog',state='hidden')
 p.fill('#pass','testpass123');p.fill('#again','testpass123');p.click('#login button');p.wait_for_selector('nav button')
 act('page:7');act('template');act('usetemplate:1');submit()
 assert 'Семейная поездка' in p.inner_text('main')
 ids=p.evaluate("db.items.map(i=>i.id)")
 assert len(ids)==4
 assert p.evaluate("canChain(db.items)&&blocked(db.items[1])&&!blocked(db.items[0])")
 act('goalopen:'+p.evaluate('db.projects[0].id'))
 assert p.locator('summary').get_by_text('Ожидают предыдущий шаг',exact=False).count()==1
 p.locator('summary').filter(has_text='Ожидают предыдущий шаг').click()
 act('toggle:'+ids[1])
 p.wait_for_selector('#toast')
 assert 'предыдущий' in p.inner_text('#toast')
 act('toggle:'+ids[0]);p.wait_for_timeout(300)
 assert p.evaluate('db.items[0].done&&!blocked(db.items[1])&&blocked(db.items[2])')
 act('page:7');assert '25%' in p.inner_text('main')
 # create a cycle: first task after second (second already after first)
 act('page:1');act('edit:'+ids[1]);p.locator('dialog summary').click() if not p.locator('dialog details').get_attribute('open')=='' else None
 p.select_option('[name=after]',ids[2]);submit(False)
 p.wait_for_selector('#err:not(:empty)');assert 'цепочку' in p.inner_text('#err')
 act('close')
 # deleting predecessor detaches its dependent
 act('edit:'+ids[1]);act('delete:'+ids[1])
 p.wait_for_selector('dialog',state='hidden')
 assert p.evaluate('db.items.length===3&&!db.items.find(i=>i.id==='+repr(ids[2])+').after')
 act('page:6');assert 'Выполнено' in p.inner_text('main')
 act('reflection');form('reflection','Больше времени для прогулки');submit();assert 'Больше времени' in p.inner_text('main')
 act('share:summary');assert 'Выполнено дел: 1' in p.input_value('#shareText')
 assert 'Семейная поездка' not in p.input_value('#shareText')
 act('close');act('page:3');act('batch');form('items','Чай\nМолоко');submit()
 act('share:shopping');assert 'Молоко' in p.input_value('#shareText');act('close')
 act('page:8');act('homeconfig')
 form('url','http://test.example');form('entities','sensor.temperature');submit(False)
 p.wait_for_selector('#err:not(:empty)')
 form('url','https://home.example.test');submit()
 assert 'адрес сохранён' in p.inner_text('main')
 assert p.evaluate('db.home.entities[0]')=='sensor.temperature'
 act('page:5');act('large');p.wait_for_selector('html.large')
 # Accessibility and overflow: new pages, both themes, enlarged text.
 findings=[]
 for width in [320,390,1366]:
  p.set_viewport_size({'width':width,'height':900})
  for i in range(9):
   act('page:'+str(i))
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),(width,i)
   if width==390:
    findings.extend(p.evaluate("""async()=> (await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}})).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])"""))
 p.set_viewport_size({'width':390,'height':844})
 act('page:5');act('theme')
 for i in range(9):
  act('page:'+str(i))
  findings.extend(p.evaluate("""async()=> (await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}})).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])"""))
 assert not findings,findings
 p.reload();p.fill('#pass','testpass123');p.click('#login button');p.wait_for_selector('nav button')
 assert p.evaluate('db.projects.length===1&&db.items.length===5&&db.large')
 assert not errors,errors
 print('Templates, prerequisites, cycle rejection, deletion, progress, share preview, home settings, accessibility and persistence OK')
 # Desktop bridge simulation. No real network or external app.
 q=ctx.new_page();q.set_default_timeout(5000)
 q.route('https://family.example/START.html',lambda r:r.fulfill(status=200,content_type='text/html',body=(root/'START.html').read_bytes()))
 q.add_init_script("""(()=>{const listeners=[];window.chrome=window.chrome||{};window.chrome.webview={postMessage:m=>{if(m?.type==='haRead'){window.testRequest=m;setTimeout(()=>listeners.forEach(f=>f({data:{type:'haResult',request:m.request,states:[{entity:'sensor.temperature',state:'23.5'}]}})),50)}},addEventListener:(name,f)=>listeners.push(f)}})()""")
 q.goto('https://family.example/START.html')
 q.fill('#pass','bridgepass123');q.fill('#again','bridgepass123');q.click('#login button')
 q.wait_for_selector('nav button')
 q.evaluate("""async()=>{await commit({...db,home:{url:'https://home.example.test',entities:['sensor.temperature']}});view=8;render()}""")
 q.locator('[data-act=homeread]').click();q.fill('[name=token]','test-only');q.locator('dialog form button:not([type])').click()
 q.wait_for_selector('.devices')
 assert '23.5' in q.inner_text('.devices')
 assert q.evaluate("testRequest.url==='https://home.example.test'&&!JSON.stringify(db).includes('test-only')")
 print('Desktop Home Assistant bridge simulation OK')
 b.close()
