"""Local pilot diary with no third-party telemetry."""
from pathlib import Path
import os,json
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('BROWSER'),args=['--no-sandbox'])
 p=b.new_page(viewport={'width':320,'height':780})
 p.set_default_timeout(5000)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto((root/'START.html').as_uri())
 p.fill('#pass','sample-only-pilot');p.fill('#again','sample-only-pilot');p.click('#login button')
 p.click('[data-act="page:5"]');p.click('[data-act=pilot]')
 assert p.evaluate('modal.scrollWidth<=modal.clientWidth')
 p.fill('[name=plans]','5');p.fill('[name=offers]','4');p.fill('[name=quiet]','5')
 p.click('dialog form button.primary')
 p.wait_for_selector('dialog #err:not(:empty)')
 p.fill('[name=quiet]','3');p.fill('[name=minutes]','15');p.click('dialog form button.primary')
 p.wait_for_selector('dialog',state='hidden')
 p.click('[data-act=pilot]')
 assert '75.0%' in p.inner_text('dialog')
 with p.expect_download() as export:p.click('#exportPilot')
 row=json.loads(Path(export.value.path()).read_text())[0]
 assert set(row)==set('day period plans offers missed quiet minutes'.split()) and row['minutes']==15
 p.click('dialog [data-act=close]')
 p.evaluate("""async()=>await commit({...db,people:['А','Б'],items:[60,10,60,10].map((minutes,i)=>({id:uuid(),kind:'task',day:today(),minutes,title:'Дело '+i}))})""")
 p.click('[data-act="page:1"]');p.click('[data-act=balance]')
 for i in range(2):p.fill('[name=cap'+str(i)+']','70')
 p.click('dialog form button.primary')
 assert p.inner_text('dialog').count('70 из 70')==2
 assert p.evaluate('modal.scrollWidth<=modal.clientWidth')
 assert p.locator('dialog input:checked').count()==0
 for el in p.locator('dialog input[type=checkbox]').all():el.check()
 p.click('dialog form button.primary');p.wait_for_selector('dialog',state='hidden')
 assert p.evaluate("db.people.every(n=>db.items.filter(x=>x.owner===n).reduce((s,x)=>s+x.minutes,0)===70)")
 p.click('[data-act=undo]')
 p.wait_for_selector('#toast button',state='hidden')
 assert p.evaluate("db.items.every(x=>!x.owner)")
 assert not errors,errors
 print('PASS: pilot validation, summary, minimal export, 320px')
 b.close()
