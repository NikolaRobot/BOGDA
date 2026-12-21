import os
from playwright.sync_api import sync_playwright
from pathlib import Path
import tempfile,shutil
with sync_playwright() as pw,tempfile.TemporaryDirectory() as tmp:
 f=Path(tmp)/'START.html'
 shutil.copy(Path(__file__).resolve().parents[1]/'START.html',f)
 b=pw.chromium.launch(executable_path=os.getenv('BROWSER') or shutil.which('chromium') or None,args=['--no-sandbox'])
 p=b.new_page(viewport={'width':375,'height':800})
 p.set_default_timeout(3500)
 errors=[]
 p.on('pageerror',lambda e:errors.append(e))
 p.on('dialog',lambda d:d.accept())
 p.goto(f.as_uri())
 def click(t):p.get_by_text(t,exact=True).last.click()
 def act(a):
  target=p.locator('[data-act="'+a+'"]').first
  if not target.count() and a in ['page:4','page:6','page:7','page:8']:
   p.locator('[data-act="page:5"]').first.click()
  p.locator('[data-act="'+a+'"]').first.click()
 def fill(n,v):p.locator('dialog [name="'+n+'"]').fill(v)
 def save():click('Сохранить');p.wait_for_selector('dialog',state='hidden')
 pw1='testtest12'
 p.fill('#pass',pw1);p.fill('#again',pw1);click('Начать')
 act('capture');fill('text','Завтра в 15:00 купить молоко и записать Машу к стоматологу');click('Проверить')
 assert p.input_value('[name=time]')=='15:00'
 assert p.input_value('[name=title1]')=='записать Машу к стоматологу'
 click('Добавить');act('page:1');assert p.locator('article').count()==2
 act('page:0');act('capture');fill('text','а;б;в;г;д;е');click('Проверить');click('Добавить')
 p.wait_for_selector('main>article')
 assert p.locator('main>article').count()==5
 act('new:task');fill('title','Плавание');p.select_option('[name=repeat]','7');save()
 act('page:1');click('Плавание');fill('title','Бассейн');save()
 p.locator('article').filter(has_text='Бассейн').locator('.tick').click()
 p.locator('article').filter(has_text='Бассейн').nth(1).wait_for(state='attached')
 act('page:0');act('delegate');fill('name','Папа');click('Добавить');fill('title','Найти ключи');save()
 act('person:1');assert 'Найти ключи' not in p.inner_text('main')
 act('person:2');assert 'Найти ключи' in p.text_content('main')
 act('person:0');act('new:buy');fill('title','Молоко');fill('qty','1 л');save()
 act('page:3');click('Молоко');p.locator('[data-act^="move:"]').click();save()
 act('new:stock');fill('title','Яйца');save();assert 'Омлет' in p.inner_text('main')
 act('page:4');act('new:kid');fill('child','Даша');fill('title','Кружок');fill('day',p.evaluate('today()'));save()
 act('page:2');assert 'Кружок' in p.inner_text('main')
 for w in [320,390,1366]:
  p.set_viewport_size({'width':w,'height':780})
  for i in range(6):
   act('page:'+str(i))
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),(i,w)
 act('theme');p.wait_for_selector('html.dark')
 with p.expect_download() as d:act('export')
 backup=Path(tmp)/'test.json';d.value.save_as(backup)
 assert 'Бассейн' not in backup.read_text()
 p.reload();p.fill('#pass','wrongpassword');click('Открыть');p.wait_for_selector('#toast')
 p.fill('#pass',pw1);click('Открыть');act('page:4');assert 'Кружок' in p.inner_text('main')
 act('page:5');act('wipe');fill('check','УДАЛИТЬ');click('Удалить');p.wait_for_selector('#again')
 p.set_input_files('#file',backup);fill('secret',pw1);click('Заменить');act('page:4')
 assert 'Кружок' in p.inner_text('main')
 # HTTP simulation only, no external traffic
 p.evaluate("""() => {
 window.fetch=async(url,opt)=>{
 let data=JSON.parse(opt.body||'{}')
 if(url.includes('/auth/'))return Response.json({user:{id:'00000000-0000-4000-a000-000000000001'},access_token:'dummy'})
 if(opt.method==='POST')window.remote=data
 if(opt.method==='PATCH'){
 if(!url.endsWith(window.remote.revision))return Response.json([])
 window.remote=data
 }
 return Response.json([window.remote])
 }
 }""")
 def login():
  act('page:5');act('cloud')
  for k,v in dict(url='https://test.supabase.co',api='sb_publishable_test',email='qa@example.com',password='test').items():fill(k,v)
  click('Войти')
 login();act('push');p.wait_for_selector('dialog',state='hidden')
 assert p.evaluate('remote.payload===saved')
 act('cloud');act('pull');fill('secret',pw1);click('Заменить')
 p.wait_for_selector('dialog',state='hidden')
 act('page:5');act('cloud');act('logout')
 login();p.evaluate("remote.revision='changed'");act('push')
 p.wait_for_selector('#err:not(:empty)')
 assert 'обновил' in p.inner_text('#err')
 click('×')
 act('page:5')
 with p.expect_download() as d:act('ics')
 assert 'BEGIN:VEVENT' in d.value.path().read_text()
 assert not errors,errors
 print('Local browser scenarios OK',b.version)
 b.close()
