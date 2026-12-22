"""Smoke test the public package built from the repository."""
from pathlib import Path
from tempfile import TemporaryDirectory
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from functools import partial
from playwright.sync_api import sync_playwright
import os, subprocess, sys, shutil

root = Path(__file__).resolve().parents[1]
class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

with TemporaryDirectory() as target, sync_playwright() as pw:
    subprocess.run([sys.executable, root/'prepare_site.py', target], check=True)
    assert len([p for p in Path(target).rglob('*') if p.is_file()]) == 16
    server = ThreadingHTTPServer(('127.0.0.1',0), partial(Handler, directory=target))
    Thread(target=server.serve_forever,daemon=True).start()
    address = f'http://127.0.0.1:{server.server_port}/'
    browser = pw.chromium.launch(executable_path=os.getenv('BROWSER') or shutil.which('chromium') or None,args=['--no-sandbox'])
    ctx = browser.new_context()
    page = ctx.new_page()
    page.set_default_timeout(7000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('response', lambda r: errors.append(r.url) if r.status >= 400 else None)
    page.add_init_script((root/'node_modules/axe-core/axe.min.js').read_text())
    page.goto(address)
    for width in [320,390,768,801,1024,1440]:
        page.set_viewport_size(dict(width=width,height=900))
        page.evaluate('document.fonts.ready')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), width
    issues = page.evaluate("async()=> (await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}})).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])")
    assert not issues, issues
    page.locator('input').nth(1).check()
    assert page.locator('output').inner_text() == '2 из 3'
    page.locator('#levels button').last.click()
    assert 'покупки' in page.locator('#lesson').inner_text()
    assert not page.locator('#open-family').is_visible()
    page.locator('a[href$="#year"]').click()
    page.wait_for_selector('#annual')
    assert page.locator('.yearIdea').count() == 240
    page.goto(address)
    page.locator('a[href$="#demo"]').last.click()
    page.wait_for_selector('nav button')
    assert page.url.endswith('/app/index.html')
    page.evaluate('async()=>{await navigator.serviceWorker.ready}')
    ctx.set_offline(True)
    page.reload()
    page.wait_for_selector('#pass')
    page.locator('[data-act="install"]').first.click()
    page.get_by_text('Копия ежедневника доступна без сети.').wait_for()
    page.reload()
    page.locator('[data-act="family"]').first.click()
    page.locator('input[type=url]').wait_for()
    assert page.url.endswith('/app/index.html') and not errors, errors
    browser.close()
    server.shutdown()
    print('PASS: website, six widths, axe, checklist, demo, offline app and server prompt')
