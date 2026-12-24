"""PLAN-02: withdrawing a batch must preserve the accepted task and its diary link."""
import os
from pathlib import Path
import subprocess
import tempfile

from playwright.sync_api import sync_playwright

server = Path(__file__).resolve().parents[1] / 'server'
origin = 'http://localhost:8787'


def api(context, action, **payload):
    response = context.request.post(origin + '/api/' + action, data=payload,
                                    headers={'Origin': origin})
    assert response.ok, (action, response.status)
    return response.json()


with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    env = dict(os.environ, BOGDA_DATA=tmp, BOGDA_ORIGIN=origin)
    process = subprocess.Popen(['node', 'app.mjs'], cwd=server, env=env,
                               stdout=subprocess.PIPE, text=True)
    try:
        assert 'BOGDA' in process.stdout.readline()
        browser = pw.chromium.launch(executable_path=os.getenv('BROWSER'), args=['--no-sandbox'])
        owner, member = browser.new_context(), browser.new_context()
        code = subprocess.check_output(['node', 'app.mjs', 'create'], cwd=server,
                                       env=env, text=True).split()[-1]
        for context, login in [(owner, 'owner'), (member, 'member')]:
            if context == member:
                code = api(owner, 'invite', role='member')['code']
            api(context, 'passwordRegister', code=code, login=login, name=login,
                password='temporary test phrase')
        recipient = api(member, 'state')['id']
        page = owner.new_page()
        page.set_default_timeout(6000)
        page.goto(origin)
        for field in ['#pass', '#again']:
            page.fill(field, 'temporary diary pass')
        page.click('#login button')
        page.wait_for_selector('nav button')
        page.evaluate("""async()=>await commit({...db,items:[
            {id:uuid(),kind:'task',title:'Забрать заказ',day:today()},
            {id:uuid(),kind:'task',title:'Полить цветы',day:today()}]})""")
        page.click('[data-act="page:1"]')
        page.click('[data-act="handoff:task"]')
        page.check('dialog [name=pick0]')
        page.check('dialog [name=pick1]')
        page.select_option('dialog [name=who]', recipient)
        page.click('dialog form button.primary')
        page.wait_for_selector('dialog:has-text("Добавлено")')
        cards = api(member, 'state')['cards']
        assert len(cards) == 2 and all(c['status'] == 'waiting' for c in cards)
        assert page.evaluate('db.items.map(x=>x.boardCard).sort()') == sorted(c['id'] for c in cards)
        accepted = next(c for c in cards if c['title'] == 'Полить цветы')
        api(member, 'accept', actor=recipient, id=accepted['id'], rev=accepted['rev'])

        page.click('dialog form button.primary')
        page.wait_for_selector('dialog', state='hidden')
        kept = api(member, 'state')['cards']
        links = page.evaluate('db.items.filter(x=>x.boardCard)')
        print(f"sent=2, accepted=1, cards={len(kept)}, diary_links={len(links)}")
        assert len(kept) == 1 and kept[0]['id'] == accepted['id'] and kept[0]['who'] == recipient
        assert len(links) == 1, 'PLAN-02: partial cancellation lost the accepted diary link'
        assert links[0]['boardCard'] == accepted['id'] and links[0]['title'] == accepted['title']
        assert links[0]['boardActor'] == api(owner, 'state')['id']
        assert page.evaluate('db.items.length===2 && !db.items[0].boardCard && !db.items[0].boardActor')

        api(member, 'toggle', id=kept[0]['id'], rev=kept[0]['rev'])
        page.click('[data-act=responses]')
        page.check('dialog [name=mark0]')
        page.click('dialog form button.primary')
        page.wait_for_selector('dialog', state='hidden')
        assert page.evaluate('!db.items[0].done && db.items[1].done')
        print('PASS: only the accepted task received completion in the diary')
        browser.close()
    finally:
        process.terminate()
        process.wait(timeout=6)
