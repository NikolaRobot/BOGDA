"""Exercise real passkey registration, a new device, staff boundaries and moderation."""
from pathlib import Path
import os, subprocess as sp, tempfile
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]/'server'
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
 env=dict(os.environ,BOGDA_DATA=tmp,BOGDA_ORIGIN='http://localhost:8787',DEEPSEEK_API_KEY='')
 proc=sp.Popen(['node','app.mjs'],cwd=root,env=env,stdout=sp.PIPE,text=True)
 try:
  assert 'BOGDA' in proc.stdout.readline()
  browser=pw.chromium.launch(executable_path=os.getenv('BROWSER'),args=['--no-sandbox'])
  errors=[]
  def enter(n,code):
   p=browser.new_context(viewport=dict(width=360,height=820)).new_page()
   p.on('pageerror',lambda e:errors.append(str(e)))
   p.on('dialog',lambda d:d.accept())
   p.set_default_timeout(5500)
   s=p.context.new_cdp_session(p)
   s.send('WebAuthn.enable')
   s.send('WebAuthn.addVirtualAuthenticator',{'options':dict(protocol='ctap2',transport='internal',hasResidentKey=True,hasUserVerification=True,isUserVerified=True,automaticPresenceSimulation=True)})
   p.goto('http://localhost:8787/family')
   if n:
    p.fill('#join [name=name]',n);p.fill('#join [name=code]',code);p.click('#join button')
   else:
    p.click('#recoverPanel summary');p.fill('#recover input',code);p.click('#recover button')
   p.wait_for_selector('#board')
   return p
  def cli(action):return sp.check_output(['node','app.mjs',action],cwd=root,env=env,text=True).split()[-1]
  def api(p,action,status=200,**v):
   res=p.request.post('http://localhost:8787/api/'+action,data=v,headers={'Origin':'http://localhost:8787'})
   assert res.status==status,(action,res.status,status)
   return res.json()
  owner=enter('Владелец',cli('create'))
  oid=api(owner,'state')['id']
  member=enter('Папа',api(owner,'invite',role='member')['code'])
  mid=api(member,'state')['id']
  api(owner,'add',title='Футбол',kind='task',who=mid)
  offer=api(member,'state')['cards'][0]
  assert not offer['who'] and offer['recipient']==mid
  api(member,'accept',actor=mid,id=offer['id'],rev=offer['rev'])
  member.click('[data-tab=account]')
  member.click('#security >> xpath=../summary')
  member.fill('#security [name=login]','old-profile')
  for field in ['password','repeat']:member.fill('#security [name='+field+']','temporary sample passphrase')
  member.click('#security button')
  member.wait_for_selector('#myLogin',state='attached')
  assert api(member,'state')['authInfo']['login']=='old-profile'
  member.click('[data-op=recoveryCode]')
  code=member.inner_text('#secretBox code')
  new=enter('',code)
  assert api(new,'state')['id']==mid and api(new,'state')['cards'][0]['who']==mid
  api(member,'state',401)
  api(member,'passwordLogin',403,login='old-profile',password='temporary sample passphrase')
  api(new,'start',403,recover=True,code=code)
  api(new,'logoutOthers',actor=mid)
  api(new,'setWords',403,actor=mid,words=['тест'])
  api(owner,'setWords',actor=oid,words=['Тёст','два слова'])
  api(new,'add',422,kind='task',title='🧩 ТЕСТ!')
  api(new,'add',422,kind='meal',title='Обед',day='2027-01-01',ingredients='два, слова')
  api(new,'add',kind='buy',title='Тесто')
  api(new,'comment',422,id=api(new,'state')['cards'][0]['id'],rev=1,text='тест')
  rc=api(new,'recoveryCode',actor=mid)['code']
  api(owner,'ban',actor=oid,id=mid)
  api(new,'state',401);api(new,'start',403,recover=True,code=rc)
  assert api(owner,'state')['blocked'][0]['id']==mid
  assert all(not x['who'] for x in api(owner,'state')['cards'])
  api(owner,'add',400,kind='task',title='Ужин',who=mid)
  api(owner,'unban',actor=oid,id=mid)
  new.reload();new.click('#login');new.wait_for_selector('#board')
  api(new,'inviteStaff',403,actor=mid)
  admin=enter('Администратор',cli('admin'))
  aid=api(admin,'state')['id']
  admin.click('[data-tab=account]');admin.click('[data-op=inviteStaff]')
  staff=enter('Агент',admin.inner_text('#secretBox code'))
  sid=api(staff,'state')['id']
  assert not api(staff,'state')['cards'] and not api(admin,'state')['cards']
  api(staff,'inviteStaff',403,actor=sid)
  api(staff,'add',403,kind='task',title='Проверка')
  api(admin,'ban',403,actor=aid,id=mid)
  ticket=api(owner,'supportOpen',actor=oid,topic='Доска',body='Как добавить дело?')['id']
  api(staff,'supportClaim',actor=sid,id=ticket,rev=1)
  assert api(staff,'supportThread',actor=sid,id=ticket)['posts'][0]['body']=='Как добавить дело?'
  api(admin,'ban',actor=aid,id=sid)
  api(staff,'state',401)
  owner.click('[data-tab=task]')
  owner.click('#refresh')
  owner.wait_for_selector('#cards article')
  owner.fill('#findCard','Футбол')
  assert owner.locator('#cards article').count()==1
  assert not errors,errors
  print('PASS: new-device recovery, code replay, bans, family filter, staff signup, queue isolation and board search')
 finally:
  proc.terminate();proc.wait(timeout=6)
