"""Exercise real controls, rollback and sandbox isolation with an existing vault."""
from pathlib import Path
import os, shutil
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.getenv('BROWSER') or shutil.which('chromium') or None, args=['--no-sandbox'])
    p = b.new_page(viewport={'width':320,'height':800})
    p.set_default_timeout(4500)
    errors, external = [], []
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('request',lambda r:external.append(r.url) if r.url.startswith('http') else None)
    p.add_init_script((root/'node_modules/axe-core/axe.min.js').read_text())
    p.goto((root/'START.html').as_uri())
    for s in ['#pass','#again']:
        p.fill(s,'only-fictional-data')
    p.click('#login button')
    p.wait_for_selector('nav button')
    p.click('main [data-act=guide]')
    assert p.is_visible('dialog [data-act=school]')
    p.click('[data-act=close]')
    p.evaluate("async()=>await change([{id:uuid(),kind:'buy',title:'чай'}],'ok')")
    before = p.evaluate('localStorage.getItem(slot)')
    p.reload()
    p.click('[data-act=demo]')
    assert p.evaluate('trial&&valid(db)&&!db.items.some(x=>x.title==="чай")')
    def guide(n):
        p.click('#demoBar [data-act=guide]')
        assert p.locator('dialog progress').get_attribute('value')==str(n)
        assert p.evaluate('modal.clientWidth>=modal.scrollWidth && document.documentElement.scrollWidth<=innerWidth')
    def advance():
        p.click('dialog details[open] button')
    guide(0)
    findings=p.evaluate("""async()=> (await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}})).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])""")
    assert not findings, findings
    advance()
    p.click('#toast button')
    guide(0)
    advance()
    guide(1)
    advance()
    assert p.input_value('dialog [name=time]')=='16:00'
    p.click('dialog form>button.primary')
    guide(2)
    advance()
    guide(2)
    advance()
    p.fill('dialog [name=qty]','2')
    p.click('dialog form>button.primary')
    guide(3)
    advance()
    p.locator('.handoffList input').first.check()
    p.click('dialog form>button.primary')
    p.wait_for_selector('#shareText')
    p.click('[data-act=close]')
    guide(4)
    p.once('dialog',lambda d:d.accept())
    p.click('dialog [data-act=guideReset]')
    assert p.evaluate('lessons().every(x=>!x.done)')
    assert p.evaluate('localStorage.getItem(slot)')==before
    p.reload()
    p.fill('#pass','only-fictional-data')
    p.click('#login button')
    p.wait_for_selector('nav button')
    assert p.evaluate('!trial&&db.items.length===1')
    p.click('main [data-act=guide]')
    assert p.is_visible('dialog [data-act="handoff:buy"]')
    assert not errors and not external, (errors,external)
    b.close()
    print('PASS: sandbox, four levels, undo, suggestions, reset, privacy and vault isolation')
