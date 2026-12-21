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
   p=b.new_page(viewport={'width':390,'height':844})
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
  ok(p,'remove',{'id':ok(m,'state')['id']});assert send(m,'state')[0]==401
  assert p.request.get(url+'/data/family.sqlite').status==404
  assert p.request.post(url+'/api/state',headers={'Origin':'https://invalid.example'},data={}).status==403
  sp.check_call(['node','app.mjs','backup'],env=env)
  p.goto(url);p.click('[data-act=family]');p.wait_for_selector('#board')
  print('PASS: registration, login, owner/member/reader, isolated families, menu, comments, version conflict, revocation, origin, backup, navigation')
 finally:proc.terminate();proc.wait()
