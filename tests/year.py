"""Annual catalogue, placement, collisions and rollback, without external data."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os,shutil

root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('BROWSER') or shutil.which('chromium') or None,args=['--no-sandbox'])
    p=b.new_page(viewport={'width':320,'height':800})
    p.set_default_timeout(5000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto((root/'START.html').as_uri())
    p.fill('#pass','bogda-year31')
    p.fill('#again','bogda-year31')
    p.click('#login button')
    p.wait_for_selector('nav button')
    p.click('[data-act="page:2"]')
    p.click('[data-act="year"]')
    assert p.locator('.yearIdea').count()==240
    assert p.evaluate('new Set(yearCatalog.map(x=>x.title)).size===240 && new Set(yearCatalog.map(x=>x.topic)).size===24')
    assert p.evaluate('modal.scrollWidth<=modal.clientWidth')
    p.select_option('[name=yAudience]',label='Отцы')
    assert p.locator('.yearIdea').count()==10
    p.fill('[name=ySearch]','дочер')
    assert p.locator('.yearIdea').count()==1
    p.click('#yAll')
    p.fill('[name=ySearch]','')
    p.locator('.yearIdea input').first.check()
    p.click('#yPreview')
    assert p.locator('[data-idea]').count()==2
    p.fill('[name=yStart]','2028-02-29')
    p.fill('[name=yTime]','14:00')
    p.select_option('[name=yRange]','0')
    p.click('#ySpread')
    assert p.is_disabled('#ySave') and 'пересечений' in p.inner_text('#yStatus')
    p.select_option('[name=yRange]','12')
    p.click('#ySpread')
    assert p.is_enabled('#ySave')
    assert p.evaluate('modal.scrollWidth<=modal.clientWidth')
    p.click('#ySave')
    p.wait_for_selector('dialog',state='hidden')
    assert p.evaluate('db.items.length===2 && valid(db) && day==="2028-02-29"')
    p.click('#toast [data-act="undo"]')
    p.wait_for_selector('#toast [data-act="undo"]',state='hidden')
    assert p.evaluate('db.items.length===0')
    p.click('[data-act="year"]')
    p.click('#yAll')
    p.click('#yPreview')
    assert p.locator('[data-idea]').count()==240
    p.fill('[name=yStart]','2029-01-01')
    p.click('#ySpread')
    assert p.locator('#yDensity span').count()==12
    p.click('#ySave')
    p.wait_for_selector('dialog',state='hidden')
    assert p.evaluate('db.items.length===240 && valid(db)')
    p.click('[data-act="year"]')
    p.locator('.yearIdea input').first.check()
    p.click('#yPreview')
    assert p.is_disabled('#ySave') and 'дублей' in p.inner_text('#yStatus')
    p.reload()
    p.fill('#pass','bogda-year31')
    p.click('#login button')
    p.wait_for_selector('nav button')
    assert p.evaluate('db.items.length===240 && valid(db)')
    assert not errors,errors
    b.close()
    print('PASS: year planner, 240 scenarios, roles, 320px, leap year, time conflicts, duplicate, rollback, persistence')
