from pathlib import Path
from playwright.sync_api import sync_playwright
import os, shutil

root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('BROWSER') or shutil.which('chromium') or None,args=['--no-sandbox'])
 p=b.new_page(viewport={'width':320,'height':800})
 p.set_default_timeout(4800)
 errors=[]
 p.on('pageerror',lambda e:errors.append(e))
 p.goto((root/'START.html').as_uri())
 p.fill('#pass','local-key-31')
 p.fill('#again','local-key-31')
 p.click('#login button')
 def click(k):p.locator(f'[data-act="{k}"]').first.click()
 def fill(k,t):p.locator(f'dialog [name="{k}"]').fill(t)
 def save():
  p.click('dialog form button:not([type])')
  p.wait_for_selector('dialog',state='hidden')
 def width():
  assert p.evaluate("document.documentElement.scrollWidth<=innerWidth && (!modal.open || modal.scrollWidth<=modal.clientWidth)")
 click('page:5');click('settings');p.select_option('[name=taskOrder]','name');save()
 click('page:4');click('childProfile')
 fill('name','Мира');fill('born','2018-02-17');fill('grade','2А');fill('clubs','Бассейн')
 p.locator('.profileIcons button').nth(2).click()
 width();save();width()
 click('childEntry:1');assert p.input_value('[name=child]')=='Мира'
 p.select_option('[name=category]','Кружки')
 p.get_by_role('button',name='Бассейн',exact=True).click()
 p.locator('.quickChips button[aria-label*="Спорт"]').click()
 p.get_by_role('button',name='Завтра',exact=True).click()
 width();save()
 click('childBirthday:1');assert p.input_value('[name=repeat]')=='year';save()
 click('page:1');click('capture')
 fill('text','@Мира завтра в 17:00 тренировка\nКупить хлеб, молоко 1,5 л\nКупить хлеб\nЯблоня\nАзбука')
 p.click('dialog form button:not([type])')
 p.wait_for_selector('#quickSummary')
 assert p.inner_text('#quickSummary').endswith('5')
 width();save()
 assert p.evaluate("db.items.some(x=>x.kind==='kid'&&x.title.includes('⚽')) && db.items.some(x=>x.kind==='buy'&&x.qty==='1,5 л') && db.items.some(x=>x.kind==='event'&&x.owner==='Мира'&&x.time==='17:00')")
 titles=p.locator('#results strong').all_inner_texts()
 assert titles.index('Азбука')<titles.index('Яблоня')
 p.select_option('[name=stateFilter]','free')
 p.fill('#search','Азбука')
 assert p.locator('#results article').count()==1
 click('resetTasks');p.select_option('[name=orderBy]','added')
 assert p.locator('#results article').count()==4
 click('page:5');click('profile:1');fill('name','Мила');save()
 p.reload();p.fill('#pass','local-key-31');p.click('#login button');p.wait_for_selector('nav button')
 assert p.evaluate("profileOf('Мила').grade==='2А' && db.items.some(x=>x.birthdayFor==='Мила'&&x.title.endsWith('Мила')) && db.items.some(x=>x.owner==='Мила') && db.items.some(x=>x.child==='Мила') && !localStorage.getItem(slot).includes('Мила')")
 assert not errors,errors
 b.close()
 print('PASS: encrypted profiles, linked child records, birthdays, smart input, emoji, filters and sorting at 320px')
