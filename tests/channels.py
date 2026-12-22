"""Local contract test for the family board. Never open a real messenger."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os, shutil, time

root = Path(__file__).resolve().parents[1]
server = root / 'server'
actor = 'test-profile'
state = dict(id=actor, role='reader', people=[dict(id=actor,name='Аня',role='reader')], cards=[], comments=[])
channels = dict(telegram=dict(enabled=True,linked=False,url='https://t.me/test_bot'),
                max=dict(enabled=False,linked=False,url='https://example.org'),
                preview='Мои дела · 0\nОбщие дела · 0\nПокупки · 0')
errors, calls = [], []

def route(r):
    request = r.request
    assert request.url.startswith('https://board.test/')
    path = request.url.removeprefix('https://board.test/')
    if path == 'api/state':
        return r.fulfill(json=state)
    if path.startswith('api/'):
        data = request.post_data_json
        assert data['actor'] == actor
        calls.append((path, data.get('channel')))
        if path == 'api/channels':
            return r.fulfill(json=channels)
        if path == 'api/pair':
            return r.fulfill(json=dict(code='ONE_TIME',expires=int(time.time()*1000)+300000))
        if path == 'api/unlink':
            channels[data['channel']]['linked'] = False
            return r.fulfill(json={})
        raise AssertionError(path)
    if path in ['family.css','family.js','channels.js','rotation.js','weekly.js','family']:
        return r.fulfill(path=server/('family.html' if path=='family' else path))
    return r.fulfill(body='', content_type='text/javascript')

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('BROWSER') or shutil.which('chromium') or None,args=['--no-sandbox'])
    page = browser.new_page(viewport={'width':320,'height':800})
    page.set_default_timeout(4000)
    page.add_init_script((root/'node_modules/axe-core/axe.min.js').read_text())
    page.route('**/*', route)
    page.on('pageerror', lambda e:errors.append(str(e)))
    page.on('dialog', lambda d:d.accept())
    page.goto('https://board.test/family')
    page.click('[data-tab=channels]')
    page.wait_for_selector('#channel-max')
    assert 'Читатель' in page.inner_text('#roleTip')
    assert not page.locator('#channel-max button').count()
    assert not page.locator('#channel-max a').count()
    assert page.get_attribute('#channel-telegram a','href')=='https://t.me/test_bot'
    assert 'Аня' not in page.inner_text('#previewText')
    page.click('#channel-telegram button')
    assert page.inner_text('.pairCommand') == '/link ONE_TIME'
    for color in ['light','dark']:
        page.emulate_media(color_scheme=color)
        violations = page.evaluate("""async()=> (await axe.run(document,{
            runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}
        })).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])""")
        assert not violations,(color, violations)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    page.evaluate('channelCenter.hideCodes()')
    assert 'ONE_TIME' not in page.content()
    page.click('button:has-text("Отменить код")')
    page.wait_for_selector('#channel-telegram button:has-text("Получить код")')
    assert ('api/unlink', 'telegram') in calls
    channels['max'].update(enabled=True,url='https://max.ru/test_bot')
    page.click('#refresh')
    page.click('#channel-max button')
    page.wait_for_selector('.pairCommand')
    channels['max']['linked'] = True
    page.click('button:has-text("Обновить статус")')
    page.wait_for_selector('#channel-max .active')
    assert 'ONE_TIME' not in page.content()
    page.click('#channel-max button')
    page.wait_for_selector('#channel-max button:has-text("Получить код")')
    assert ('api/unlink', 'max') in calls
    page.click('#channel-max button')
    page.wait_for_selector('.pairCommand')
    page.click('[data-tab=task]')
    assert 'ONE_TIME' not in page.content()
    assert not errors,errors
    browser.close()
    print('PASS: reader channels, preview, disabled provider, code privacy, pairing, revoke and 320px layout with local fixtures')
