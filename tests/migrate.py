"""Run against a known prior release. No real family data used."""
import os,sys,shutil
from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('BROWSER') or shutil.which('chromium') or None,args=['--no-sandbox'])
 p=b.new_page()
 p.set_default_timeout(4500)
 p.goto(Path(sys.argv[1]).resolve().as_uri())
 for i in ['#pass','#again']:p.fill(i,'migration-demo')
 p.click('#login button')
 p.wait_for_selector('nav button')
 p.evaluate("""async()=>await change(parse('Завтра в 14:00 Тест переноса'),'OK')""")
 old=p.evaluate('saved')
 p.goto((Path(__file__).resolve().parents[1]/'START.html').as_uri())
 p.on('dialog',lambda d:d.accept())
 p.evaluate('s=>restore(s)',old)
 p.fill('[name=secret]','migration-demo')
 p.click('dialog form button:not([type])')
 p.wait_for_selector('nav button')
 assert p.evaluate('db.items[0].title')=='Тест переноса'
 p.evaluate('s=>{let a=JSON.parse(s);a.body=(a.body[0]==="a"?"b":"a")+a.body.slice(1);restore(JSON.stringify(a))}',old)
 p.fill('[name=secret]','migration-demo')
 p.click('dialog form button:not([type])')
 p.wait_for_selector('#err:not(:empty)')
 assert p.evaluate('db.items[0].title')=='Тест переноса'
 print(sys.argv[1]+' import and damaged copy rejection OK')
 b.close()
