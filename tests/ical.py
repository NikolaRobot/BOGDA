from pathlib import Path
from playwright.sync_api import sync_playwright
import os,shutil
root=Path(__file__).resolve().parents[1]
calendar='\r\n'.join([
 'BEGIN:VCALENDAR','VERSION:2.0','BEGIN:VEVENT','UID:test1','DTSTART:20261225T153000','DTEND:20261225T155500','SUMMARY:Встреча\\, тест','END:VEVENT',
 'BEGIN:VEVENT','DTSTART;VALUE=DATE:20261226','SUMMARY:Выходной','END:VEVENT',
 'BEGIN:VEVENT','DTSTART;TZID=America/New_York:20261225T153000','SUMMARY:TZ','END:VEVENT',
 'BEGIN:VEVENT','DTSTART;TZID=No/Such_Zone:20261225T153000','SUMMARY:Unknown','END:VEVENT',
 'BEGIN:VEVENT','DTSTART:20261225T153000','RRULE:FREQ=DAILY','SUMMARY:Recurring','END:VEVENT',
 'BEGIN:VEVENT','DTSTART:20260231T153000','SUMMARY:Invalid','END:VEVENT',
 'END:VCALENDAR',''])
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('BROWSER') or shutil.which('chromium') or None,args=['--no-sandbox'])
 p=b.new_page();p.set_default_timeout(5000)
 p.goto((root/'START.html').as_uri())
 p.fill('#pass','testpass123');p.fill('#again','testpass123');p.click('#login button')
 p.wait_for_selector('nav button')
 assert p.evaluate("()=>{const e=calendarEvents("+repr(calendar)+").events.find(i=>i.title==='TZ'),d=new Date('2026-12-25T20:30:00Z');return e.day===iso(d)&&e.time===pad(d.getHours())+':'+pad(d.getMinutes())}")
 p.evaluate('s=>importCalendar(s)',calendar)
 assert 'Новых событий: 3. Повторов: 0. Пропущено: 3.' in p.inner_text('dialog')
 p.uncheck('[name=item1]');p.uncheck('[name=item2]')
 p.locator('dialog form button:not([type])').click();p.wait_for_selector('dialog',state='hidden')
 assert p.evaluate('db.items.length===1&&db.items[0].title==="Встреча, тест"&&db.items[0].minutes===25')
 p.evaluate('s=>importCalendar(s)',calendar)
 assert 'Новых событий: 2. Повторов: 1. Пропущено: 3.' in p.inner_text('dialog')
 p.locator('dialog form button:not([type])').click();p.wait_for_selector('dialog',state='hidden')
 assert p.evaluate('db.items.length===3')
 p.evaluate('s=>importCalendar(s)',calendar)
 assert 'Новых событий: 0. Повторов: 3.' in p.inner_text('dialog')
 p.click('dialog [data-act=close]')
 for change in ['SEQUENCE:2\nDTSTART:20261225T173000\nSUMMARY:Перенос','SEQUENCE:3\nSTATUS:CANCELLED']:
  p.evaluate('s=>importCalendar(s)','BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:test1\n'+change+'\nEND:VEVENT\nEND:VCALENDAR')
  assert not p.is_checked('[name=edit0]')
  p.check('[name=edit0]');p.click('dialog form button.primary');p.wait_for_selector('dialog',state='hidden')
  if 'CANCELLED' in change:assert p.evaluate('db.items.length===2')
  else:assert p.evaluate("db.items.length===3&&db.items[0].time==='17:30'")
 print('ICS import: preview, selection, duration, dedup and unsupported event rejection OK')
 b.close()
