import subprocess as sp,os,tempfile,time,sys
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
os.chdir(root/'server')
url='http://localhost:8787'
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 env=dict(os.environ,BOGDA_DATA=tmp,BOGDA_ORIGIN=url)
 proc=sp.Popen(['node','app.mjs'],env=env,stdout=sp.PIPE,text=True)
 try:
  assert 'BOGDA' in proc.stdout.readline()
  def code():return sp.check_output(['node','app.mjs','create'],env=env,text=True).split()[-1]
  b=pw.chromium.launch(executable_path=os.getenv('BROWSER') or None,args=['--no-sandbox','--no-proxy-server'])
  def enter(n,c):
   p=b.new_context(viewport={'width':390,'height':844}).new_page()
   p.set_default_timeout(4500)
   p.on('pageerror',lambda e:print(e))
   s=p.context.new_cdp_session(p)
   s.send('WebAuthn.enable')
   s.send('WebAuthn.addVirtualAuthenticator',{'options':dict(protocol='ctap2',transport='internal',hasResidentKey=True,hasUserVerification=True,isUserVerified=True,automaticPresenceSimulation=True)})
   p.goto(url+'/family')
   p.fill('[name=name]',n);p.fill('[name=code]',c);p.click('#join button')
   try:p.wait_for_selector('#board')
   except:print(p.inner_text('body'));raise
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
   return p
  def send(p,a,v={}):return p.evaluate("""async ([a,v])=>{let r=await fetch('/api/'+a,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(v)});return [r.status,await r.json()]}""",[a,v])
  def ok(p,a,v={}):
   status,out=send(p,a,v);assert status==200,(a,status);return out
  one=code();p=enter('Владелец',one)
  assert send(p,'start',dict(register=True,code=one,name='No'))[0]==403
  p.click('#logout');p.wait_for_selector('#login');p.click('#login');p.wait_for_selector('#board')
  p.click('[data-tab=meal]');p.fill('[name=title]','Салат');p.fill('[name=ingredients]','Сыр, хлеб, сыр');p.click('#add button')
  p.click('[data-cmd=shop]');p.wait_for_selector('#msg')
  assert len(ok(p,'state')['cards'])==3
  m=enter('Партнёр',ok(p,'invite',{'role':'member'})['code'])
  r=enter('Гость',ok(p,'invite',{'role':'reader'})['code'])
  q=enter('Другая семья',code())
  assert not ok(q,'state')['cards']
  x=ok(m,'state')['cards'][0]
  assert send(q,'toggle',x)[0]==404 and send(r,'toggle',x)[0]==403 and send(m,'delete',x)[0]==403
  ok(m,'comment',dict(x,text='По пути'))
  assert send(p,'toggle',x)[0]==409 and ok(p,'state')['comments'][0]['body']=='По пути'
  ok(p,'add',dict(kind='task',title='Забрать форму',day=m.evaluate('date(new Date())')))
  m.click('#refresh');m.wait_for_selector('[data-cmd=claim]')
  assert 'Забрать форму' in m.inner_text('#brief')
  task=ok(m,'state')['cards'][0]
  assert send(r,'claim',task)[0]==403 and send(q,'claim',task)[0]==404
  m.click('[data-cmd=claim]');m.wait_for_selector('[data-cmd=release]')
  assert send(p,'claim',task)[0]==409
  claimed=ok(p,'state')['cards'][0]
  assert claimed['who']==ok(m,'state')['id'] and send(p,'release',claimed)[0]==409
  m.click('[data-cmd=release]');m.wait_for_selector('[data-cmd=claim]')
  assert not ok(p,'state')['cards'][0]['who']
  assert m.evaluate('document.documentElement.scrollWidth<=innerWidth')
  # Batch isolation, validation, rollback and conflict handling.
  me=ok(p,'state')['id'];partner=ok(m,'state')['id'];reader=ok(r,'state')['id']
  row={'kind':'buy','title':'Груши','day':''}
  payload=dict(actor=me,who='',rows=[row])
  assert send(r,'batch',dict(payload,actor=reader))[0]==403
  assert send(q,'batch',payload)[0]==409
  assert send(p,'batch',dict(payload,who=reader))[0]==409
  assert send(p,'batch',dict(payload,who=ok(q,'state')['id']))[0]==409
  assert send(p,'batch',dict(payload,rows=[row,dict(row,kind='task',day='2027-02-30')]))[0]==400
  assert not any(c['title']=='Груши' for c in ok(p,'state')['cards'])
  assert send(p,'batch',dict(payload,rows=[row]*51))[0]==400
  a=ok(p,'batch',dict(payload,rows=[row,dict(row,title=' гРУШИ '),dict(row,title='Киви')]))
  assert a['count']==2 and a['skipped']==1
  assert ok(m,'batch',dict(payload,actor=partner))['count']==0
  assert send(m,'withdraw',dict(actor=partner,batch=a['batch']))[0]==404
  pear=next(c for c in ok(m,'state')['cards'] if c['title']=='Груши')
  ok(m,'claim',pear)
  assert ok(p,'withdraw',dict(actor=me,batch=a['batch']))==dict(removed=1,kept=1)
  assert not ok(q,'state')['cards']
  # Preview food across multiple days and remove items already at home.
  p.click('[data-tab=meal]')
  dates=p.evaluate('dates')
  ok(m,'add',dict(kind='meal',day=dates[1],title='Суп',ingredients=' Лук, МОРКОВЬ, сыр'))
  ok(m,'add',dict(kind='meal',day=dates[2],title='Плов',ingredients='лук, рис'))
  ok(m,'add',dict(kind='meal',day='2099-01-01',title='Потом',ingredients='Мёд'))
  p.click('#refresh')
  p.wait_for_selector('[data-day="'+dates[2]+'"]:has-text("•")')
  p.click('[data-day="'+dates[1]+'"]')
  assert 'Суп' in p.inner_text('#cards') and 'Плов' not in p.inner_text('#cards')
  p.fill('#viewDay','2099-01-01')
  assert 'Потом' in p.inner_text('#cards')
  p.click('#batchOpen')
  assert p.locator('.batchList input').count()==3
  assert 'Мёд' not in p.inner_text('.batchList')
  for w in (320,390,1366):
   p.set_viewport_size({'width':w,'height':844})
   assert p.evaluate("document.documentElement.scrollWidth<=innerWidth && panel.scrollWidth<=panel.clientWidth")
  p.set_viewport_size({'width':390,'height':844})
  if os.getenv('BOGDA_SCREENSHOT'):p.screenshot(path=os.environ['BOGDA_SCREENSHOT'])
  assert 'Уже на доске · 2' in p.inner_text('#batchPanel')
  soup=next(c for c in ok(m,'state')['cards'] if c['title']=='Суп')
  ok(m,'comment',dict(soup,text='Готовлю вечером'))
  p.click('#publishBatch')
  p.wait_for_selector('#batchMessage:not(:empty)')
  assert not any(c['title']=='рис' for c in ok(m,'state')['cards'])
  p.click('#dismiss');p.click('#refresh')
  p.wait_for_selector('button#batchOpen')
  p.wait_for_selector('[data-day="'+dates[1]+'"]')
  p.click('[data-day="'+dates[1]+'"]')
  p.wait_for_selector('#cards summary:has-text("Обсуждение · 1")')
  p.click('#batchOpen')
  p.locator('.batchList input').first.uncheck()
  p.select_option('#assignee',partner)
  p.click('#publishBatch');p.wait_for_selector('#withdrawBatch')
  assert len([c for c in ok(p,'state')['cards'] if c['kind']=='buy' and c['who']==partner])==3
  p.click('#withdrawBatch');p.wait_for_selector('#batchPanel',state='hidden')
  p.click('[data-tab=task]');p.click('#batchOpen')
  p.fill('#pasteRows','2027-01-03 | Забрать форму\nПроверить окно')
  p.click('#parseRows');p.click('#publishBatch');p.wait_for_selector('#goBatch')
  p.click('#goBatch');p.wait_for_selector('#batchPanel',state='hidden')
  assert 'Проверить окно' in p.inner_text('#cards')
  # Share a selected record only. The personal note must stay on the device.
  d=p.context.new_page()
  d.set_default_timeout(5000)
  posts=[]
  d.on('request',lambda req:posts.append(req.post_data) if req.url.endswith('/api/batch') else None)
  d.goto(url);d.fill('#pass','test-family27');d.fill('#again','test-family27');d.click('#login button')
  d.wait_for_selector('nav button')
  d.evaluate("""async()=>await commit({...db,items:[
    {id:uuid(),kind:'task',title:'Собрать посылку',day:today(),note:'Личное'},
    {id:uuid(),kind:'task',title:'Сюрприз',day:today()},
    {id:uuid(),kind:'buy',title:'Кофе',qty:'200 г'}]})""")
  d.click('[data-act="page:1"]');d.click('[data-act="handoff:task"]')
  d.locator('dialog label').filter(has_text='Собрать посылку').locator('input').check()
  d.select_option('dialog [name=who]',partner)
  d.click('dialog form button.primary');d.wait_for_selector('dialog:has-text("Добавлено")')
  assert len(posts)==1 and all(t not in posts[0] for t in ['Личное','Сюрприз','Кофе'])
  assert any(c['title']=='Собрать посылку' and c['who']==partner for c in ok(m,'state')['cards'])
  d.click('dialog form button.primary');d.wait_for_selector('dialog',state='hidden')
  assert not any(c['title']=='Собрать посылку' for c in ok(m,'state')['cards'])
  d.click('[data-act="page:3"]');d.click('[data-act="handoff:buy"]')
  d.check('dialog [name=pick0]');d.click('dialog form button.primary')
  d.wait_for_selector('dialog:has-text("Добавлено")')
  assert any(c['title']=='Кофе — 200 г' for c in ok(m,'state')['cards'])
  assert d.evaluate('db.items.length===3')
  d.close()
  print('PASS: transfers, weekly menu, deduplication, assignment, private notes, rollback and partial undo')
  ok(p,'remove',{'id':ok(m,'state')['id']});assert send(m,'state')[0]==401
  assert p.request.get(url+'/data/family.sqlite').status==404
  assert p.request.post(url+'/api/state',headers={'Origin':'https://invalid.example'},data={}).status==403
  sp.check_call(['node','app.mjs','backup'],env=env)
  p.goto(url);p.click('[data-act=family]');p.wait_for_selector('#board')
  print('PASS: registration, login, owner/member/reader, isolated families, menu, comments, version conflict, revocation, origin, backup, navigation')
 finally:proc.terminate();proc.wait()
