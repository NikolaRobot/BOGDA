from playwright.sync_api import sync_playwright
from pathlib import Path
import os
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('BROWSER') or None,args=['--no-sandbox'])
 p=b.new_page(viewport={'width':360,'height':820})
 p.set_default_timeout(4500)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('dialog',lambda d:d.accept())
 p.goto((root/'START.html').as_uri())
 def click(a):p.locator('[data-act="'+a+'"]:visible').first.click()
 def save():p.click('dialog form button.primary')
 click('demo')
 assert p.evaluate("""()=>{
 const a={day:'2026-12-31',time:'23:55',owner:'A',kind:'event',minutes:15}
 const b={day:'2027-01-01',time:'00:01',owner:'B',kind:'kid'}
 const c={...b,owner:''}
 return !overlaps(a,b)&&overlaps(a,c)&&!overlaps(a,{...c,time:'00:10'})&&
 weekClashes([a,c],b.day).length===1 && !weekClashes([a,b],b.day).length&&
 messageLine('01.01 08:00–09:10 Урок',a.day).minutes===70 &&
 messageLine('01.01 08:00–09:10 Урок',a.day).day===b.day
 }""")
 for w in (320,390,1366):
  p.set_viewport_size({'width':w,'height':800})
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
 click('auditWeek')
 assert 'плаванию' in p.inner_text('dialog').lower()
 click('close')
 click('ritual')
 p.select_option('[name=routine]','3')
 p.uncheck('[name=step1]')
 save()
 assert p.evaluate("db.items.slice(-2).every(x=>x.repeat==='1'&&x.cluster==='Организация')")
 click('undo')
 click('school');p.fill('#messageDraft','31.02.2027 Встреча');save()
 assert 'дату' in p.inner_text('#err')
 p.fill('#messageDraft','Завтра 15:30–16:20 Гимнастика\nЗавтра 15:30–16:20 Гимнастика\nБез даты')
 save()
 assert 'Пересечение' in p.inner_text('dialog') and 'пропустим' in p.inner_text('dialog')
 p.uncheck('dialog [name=include2]')
 save()
 assert p.evaluate("db.items.filter(i=>i.title==='Гимнастика'&&i.minutes===50).length===1")
 click('undo')
 assert not p.evaluate("db.items.some(i=>i.title==='Гимнастика')")
 assert not errors,errors
 print('PASS week audit, midnight, per-person conflicts, rituals, message review, duplicates and undo')
 b.close()
