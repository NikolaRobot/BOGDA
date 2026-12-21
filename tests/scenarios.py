"""Three presentations, one diary. Run on fictional records only."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('BROWSER') or None,args=['--no-sandbox'])
 p=b.new_page(viewport={'width':390,'height':844})
 p.set_default_timeout(5000)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto((root/'START.html').as_uri())
 def act(key):p.locator('[data-act="'+key+'"]:visible').first.click()
 def choose(k,v):p.select_option('dialog [name='+k+']',v)
 def save():
  p.click('dialog form button.primary')
  p.wait_for_selector('dialog',state='hidden')
 def style(k):
  act('styles');choose('skin',k);choose('capacity','30');save()
  for width in (320,390,1366):
   p.set_viewport_size({'width':width,'height':844})
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),(width,k)
 p.fill('#pass','bogda-demo-25');p.fill('#again','bogda-demo-25');p.click('#login button')
 style('project')
 act('routines')
 assert p.evaluate('Object.keys(skinLabels).length===66 && clusterNames.length===10 && clusterNames.every(k=>routines[k].length===10)')
 choose('zone','Дети');act('routine:35')
 choose('stage','review');choose('energy','mid');choose('effort','high')
 choose('minutes','45');choose('repeat','7')
 p.fill('[name=buyAfter]','Тетради')
 save()
 assert 'Собрать рюкзак' in p.inner_text('.lanes') and '15 мин' in p.inner_text('.dayPanel')
 act('clusters')
 p.locator('dialog summary').nth(3).click()
 assert 'Собрать рюкзак' in p.inner_text('dialog')
 act('close')
 uid=p.evaluate('db.items[0].id')
 style('orchestra')
 assert 'Собрать рюкзак' in p.inner_text('.score')
 style('shtab')
 act('toggle:'+uid)
 p.wait_for_selector('[data-act=undo]');assert p.evaluate('db.items.length===3')
 assert p.evaluate("db.items.some(x=>x.kind==='buy'&&x.title==='Тетради') && db.items.some(x=>x.stage==='plan'&&x.day===plus(today(),7))")
 act('undo')
 p.wait_for_selector('article [data-act="toggle:'+uid+'"]');assert p.evaluate('db.items.length===1')
 assert p.evaluate("db.items[0].stage==='review'&&!db.items[0].done")
 p.reload();p.fill('#pass','bogda-demo-25');p.click('#login button')
 p.wait_for_selector('.dayPanel')
 assert p.evaluate("db.skin==='shtab'&&db.items[0].id") == uid
 assert p.evaluate("""()=>{
 const x=db.items[0],a=toggle([x,{id:uuid(),kind:'buy',title:'тЕТРАДИ'}],x)
 return a.length===3 && a.filter(y=>y.kind==='buy').length===1
 }""")
 assert not errors,errors
 print('PASS: themes, narrow layouts, templates, workload, stages, purchase automation, repeat, undo and reload')
 b.close()
