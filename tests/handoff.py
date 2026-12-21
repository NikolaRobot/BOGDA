"""The standalone diary prepares plain text only and never contacts a family server."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('BROWSER') or None,args=['--no-sandbox'])
 p=b.new_page(viewport={'width':320,'height':780})
 requests=[];errors=[]
 p.on('request',lambda r:requests.append(r.url) if r.url.startswith('http') else None)
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.set_default_timeout(4500)
 p.goto((root/'START.html').as_uri())
 def act(s):p.locator('[data-act="'+s+'"]:visible').first.click()
 act('demo')
 before=p.evaluate('db')
 act('page:1');act('handoff:task')
 assert p.is_disabled('dialog button.primary')
 p.fill('#pickSearch','полку')
 assert p.locator('.handoffList label:visible').count()==1
 p.locator('.handoffList input:visible').check()
 p.press('#pickSearch','Enter')
 assert p.is_visible('#pickSearch')
 p.click('dialog button.primary')
 assert p.input_value('#shareText')==p.evaluate('today()')+' | Разобрать полку'
 act('close');act('page:3');act('handoff:buy')
 assert p.evaluate('modal.clientWidth>=modal.scrollWidth')
 p.locator('.handoffList input').first.check()
 p.click('dialog button.primary')
 assert p.input_value('#shareText')=='Йогурт'
 assert before==p.evaluate('db')
 assert not requests and not errors,(requests,errors)
 print('PASS: offline selection, search, enter key, privacy, 320 px and no outgoing requests')
 b.close()
