from pathlib import Path
from playwright.sync_api import sync_playwright
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from functools import partial
import os,shutil
root=Path(__file__).resolve().parents[1]
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
srv=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(root/'web')))
Thread(target=srv.serve_forever,daemon=True).start()
address=f'http://127.0.0.1:{srv.server_port}/'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('BROWSER') or shutil.which('chromium') or None,args=['--no-sandbox'])
 ctx=b.new_context(viewport={'width':390,'height':844})
 p=ctx.new_page()
 p.set_default_timeout(5500)
 errors=[]
 p.on('pageerror',lambda e:errors.append(e))
 p.on('dialog',lambda d:d.accept())
 axe=(root/'node_modules/axe-core/axe.min.js').read_text()
 p.add_init_script(axe)
 p.goto(address)
 def audit(name):
  violations=p.evaluate("""async()=> (await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}})).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])""")
  if violations:print(name,violations)
  return violations
 findings=audit('login')
 p.fill('#pass','password123');p.fill('#again','password123');p.click('#login button');p.wait_for_selector('nav button')
 p.evaluate('async()=>{await navigator.serviceWorker.ready}')
 ctx.set_offline(True);p.reload()
 p.fill('#pass','password123');p.click('#login button');p.wait_for_selector('nav button')
 print('offline reload OK')
 def act(a):
  target=p.locator('[data-act="'+a+'"]').first
  if not target.count() and a in ['page:4','page:6','page:7','page:8']:
   p.locator('[data-act="page:5"]').first.click()
  p.locator('[data-act="'+a+'"]').first.click()
 def form(k,v):p.fill('dialog [name="'+k+'"]',v)
 def submit():p.locator('dialog form button:not([type])').click();p.wait_for_selector('dialog',state='hidden')
 act('me');assert p.input_value('[name=title]')=='Время для себя';submit()
 act('new:task');form('title','Особое дело');p.select_option('[name=level]','high');submit()
 assert p.locator('article strong').first.inner_text()=='Особое дело'
 p.locator('article strong').first.click();p.locator('[data-act^="later:"]').click();p.wait_for_selector('dialog',state='hidden')
 assert p.evaluate('db.items.find(i=>i.priority).day===plus(today(),1)')
 act('page:3');act('batch');form('items','Молоко,молоко; Чай\nХлеб');submit()
 assert p.locator('article').count()==3
 assert p.evaluate("""()=>{let i={...parse('спорт')[0],repeat:'1'},a=toggle([i],i);a[1].edited=true;a[1].title='другое';return toggle(a,a[0]).length===2}""")
 assert p.evaluate("""parse('во вторник в 14:25 школа','2026-12-21')[0].day==='2026-12-22'""")
 for theme in range(2):
  for i in range(6):
   act('page:'+str(i))
   findings.extend(audit(str(theme)+'/'+str(i)))
  act('theme')
 act('password');form('old','password123');form('new','second123456');form('check','second123456');submit()
 p.reload();p.fill('#pass','second123456');p.click('#login button');p.wait_for_selector('nav button')
 assert p.evaluate('db.items.length')==5
 q=ctx.new_page();q.goto(address);q.fill('#pass','second123456');q.click('#login button');q.wait_for_selector('nav button')
 p.evaluate("async()=>await change([...db.items,...parse('Проверка вкладок')],'OK')")
 assert q.evaluate("""async()=>{try{await commit(db);return false}catch(e){return e.user.includes('вкладке')}}""")
 q.close()
 p.evaluate("()=>{activeAt-=601000;checkIdle()}")
 p.wait_for_selector('#pass')
 assert not errors,errors
 assert not findings,findings
 print('Planning, password, concurrent tabs, timeout and automated accessibility checks OK')
 b.close()
srv.shutdown()
