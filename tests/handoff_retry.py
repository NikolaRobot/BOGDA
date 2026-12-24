"""PLAN-01: a committed handoff must survive five client retries.

BOGDA 33 RC1 audit, 2026-12-24, PLAN-01: the server saved a task but
the response was lost. A retry skipped the duplicate without returning
its link, so the diary could not receive the completion status.
"""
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
            {id:uuid(),kind:'task',title:'Забрать заказ',day:today()}]})""")
        page.click('[data-act="page:1"]')
        page.click('[data-act="handoff:task"]')
        page.check('dialog [name=pick0]')
        page.select_option('dialog [name=who]', recipient)
        replies = []

        def lose_reply(route):
            response = route.fetch()  # The real server has already committed.
            assert response.ok, response.status
            replies.append(response.json())
            if len(replies) <= 5:
                route.abort('connectionreset')
            else:
                route.fulfill(response=response)

        page.route('**/api/batch', lose_reply)
        for attempt in range(6):  # Initial request + five retries, last reply delivered.
            if attempt < 5:
                with page.expect_event('requestfailed', predicate=lambda r: r.url.endswith('/api/batch')):
                    page.click('dialog form button.primary')
                page.wait_for_selector('dialog #err:not(:empty)')
            else:
                page.click('dialog form button.primary')
                page.wait_for_selector('dialog:has-text("Добавлено")')
            cards = api(member, 'state')['cards']
            assert len(cards) == 1 and cards[0]['id'] == replies[0]['links'][0]['id']
        assert len(replies) == 6
        card = cards[0]
        api(member, 'accept', actor=recipient, id=card['id'], rev=card['rev'])
        api(member, 'toggle', id=card['id'], rev=card['rev'] + 1)
        assert api(owner, 'responses')['cards'][0]['done']
        linked = page.evaluate('db.items[0].boardCard') == card['id']
        print(f'POSTs={len(replies)}, cards={len(cards)}, server_done=True, diary_link={linked}')
        assert linked, 'PLAN-01: committed card missing from diary after 5 retries'
        page.click('dialog [data-act=close]')
        page.click('[data-act=responses]')
        page.check('dialog [name=mark0]')
        page.click('dialog form button.primary')
        page.wait_for_selector('dialog', state='hidden')
        assert page.evaluate('db.items[0].done')
        print('PASS: completion received and applied in diary')
        browser.close()
    finally:
        process.terminate()
        process.wait(timeout=6)
