"""Local sign-in acceptance. Only disposable accounts and simulated bot replies."""
import os, subprocess, tempfile, time, json
from pathlib import Path
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
origin='http://localhost:8787'
with tempfile.TemporaryDirectory() as d,sync_playwright() as pw:
 env=dict(os.environ,BOGDA_ORIGIN=origin,BOGDA_DATA=d,TELEGRAM_BOT_TOKEN='1:stub',MAX_BOT_TOKEN='stub',
          TELEGRAM_WEBHOOK_SECRET='x'*40,MAX_WEBHOOK_SECRET='y'*40,DEEPSEEK_API_KEY='',TELEGRAM_BOT_URL='',MAX_BOT_URL='')
 stub=Path(d)/'mock.mjs'
 stub.write_text("""import {writeFileSync} from 'node:fs'
 globalThis.fetch=async(url,req)=>{
  writeFileSync(process.env.BOGDA_DATA+'/reply',JSON.parse(req.body).text)
  return Response.json({ok:true,message:{}})
 }""")
 proc=subprocess.Popen(['node','--import',str(stub),'app.mjs'],cwd=root/'server',env=env,stdout=subprocess.PIPE,text=True)
 try:
  assert 'BOGDA' in proc.stdout.readline()
  b=pw.chromium.launch(executable_path=os.getenv('BROWSER'),args=['--no-sandbox'])
  errors=[]
  def page(path='/family'):
   p=b.new_context(viewport={'width':320,'height':824}).new_page()
   p.set_default_timeout(7000)
   p.on('pageerror',lambda e:errors.append(str(e)))
   p.on('dialog',lambda dialog:dialog.accept())
   p.add_init_script((root/'node_modules/axe-core/axe.min.js').read_text())
   p.goto(origin+path);p.wait_for_selector('#signIn')
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
   return p
  def api(p,act,status=200,**v):
   r=p.request.post(origin+'/api/'+act,data=v,headers={'Origin':origin})
   assert r.status==status,(act,r.status,status)
   return r.json()
  def invite(role):
   return subprocess.check_output(['node','app.mjs',role],cwd=root/'server',env=env,text=True).split()[-1]
  def pair(p,form,login,password):
   p.fill(form+' [name=login]',login)
   p.fill(form+' [name=password]',password)
   if form!='#signIn':p.fill(form+' [name=repeat]',password)
   p.click(form+' button[type=submit]')
  def signup(p,name,code,login,password):
   p.fill('#join [name=name]',name);p.fill('#join [name=code]',code)
   p.select_option('#join select','password')
   pair(p,'#join',login,password);p.wait_for_selector('#board')
  def expiry(p):
   return next(x for x in p.context.cookies() if x['name']=='bogda_dev')['expires']
  owner=page()
  for scheme in ('light','dark'):
   owner.emulate_media(color_scheme=scheme)
   owner.evaluate('Promise.all(document.getAnimations().map(a=>a.finished))')
   issues=owner.evaluate("""async()=> (await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}})).violations.map(x=>[x.id,x.nodes.map(n=>n.target)])""")
   assert not issues,(scheme,issues)
  key='Demo test phrase 2027'
  name='Owner@example.org'
  code=invite('create')
  signup(owner,'Тест',code,name,key)
  uid=api(owner,'state')['id']
  assert expiry(owner)==-1
  guest=page()
  api(guest,'passwordRegister',403,code=code,name='Занят',login='another',password=key)
  api(guest,'passwordLogin',403,login=name,password='Wrong test phrase')
  guest.check('#remember')
  pair(guest,'#signIn',name.lower(),key);guest.wait_for_selector('#board')
  assert 29*86400<expiry(guest)-time.time()<=31*86400
  assert api(guest,'state')['id']==uid
  owner.click('[data-tab=account]');owner.click('#security >> xpath=../summary')
  owner.fill('#security [name=current]',key)
  for field in ['password','repeat']:owner.fill('#security [name='+field+']',key+'!')
  owner.click('#security button')
  owner.wait_for_selector('#security',state='hidden')
  api(guest,'state',401)
  api(guest,'passwordLogin',403,login=name,password=key)
  rc=api(owner,'recoveryCode',actor=uid)['code']
  guest.reload();guest.wait_for_selector('#auth')
  guest.click('#forgot');guest.fill('#recover [name=code]',rc)
  guest.select_option('#recover select','password')
  pair(guest,'#recover','семья',key+'!!')
  guest.wait_for_selector('#recover',state='hidden')
  api(owner,'state',401)
  api(guest,'passwordReset',403,login='семья',code=rc,password=key)
  pair(guest,'#signIn','Семья',key+'!!');guest.wait_for_selector('#board')
  assert api(guest,'state')['id']==uid
  admin=page('/admin')
  signup(admin,'Администратор',invite('admin'),'admin-test',key)
  assert api(admin,'state')['role']=='admin'
  api(owner,'passwordLogin',403,login='admin-test',password=key)
  api(owner,'passwordLogin',login='admin-test',password=key,portal='staff',remember=True)
  assert expiry(owner)==-1
  for channel in ('telegram','max'):
   tg=channel=='telegram'
   arg=dict(actor=uid,channel=channel)
   def hook(seq,text):
    data=({'update_id':seq,'message':{'chat':{'id':12,'type':'private'},'from':{'id':12},'text':text}} if tg else
          {'update_type':'message_created','message':{'sender':{'user_id':12},'recipient':{'chat_type':'dialog'},'body':{'mid':str(seq),'text':text}}})
    headers={'X-Telegram-Bot-Api-Secret-Token':'x'*40} if tg else {'X-Max-Bot-Api-Secret':'y'*40}
    assert guest.request.post(origin+'/hooks/'+channel,data=data,headers=headers).status==200
    return (Path(d)/'reply').read_text()
   hook(1,'/link '+api(guest,'pair',**arg)['code'])
   assert 'разрешите' in hook(2,'/login')
   api(guest,'chatAccess',**arg,enabled=True)
   code=hook(3,'/login').splitlines()[-1]
   chat=page()
   chat.click('#chatBox summary');chat.fill('#chatForm input',code);chat.click('#chatForm button')
   chat.wait_for_selector('#board')
   assert api(chat,'state')['id']==uid
   api(chat,'recoveryCode',403,actor=uid)
   api(chat,'chatLogin',403,code=code)
   hook(4,'/stop')
   api(chat,'state',401)
  assert not errors,errors
  b.close()
  print('PASS: password setup, cookies, reset, role separation, both bot logins, revocation, 320px and axe')
 finally:
  proc.terminate();proc.wait(timeout=6)
