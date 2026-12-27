"""Chromium product checks. No personal files or third-party fixtures."""
from contextlib import contextmanager
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
import json
import shutil
import subprocess
from hashlib import sha256
import sys

from playwright.sync_api import sync_playwright, expect
from release import ROOT, WEB, stage

@contextmanager
def site(live):
    if live:
        yield 'https://loaff123.github.io/rankdugout/'
        return
    with TemporaryDirectory() as temp:
        stage(Path(temp)/'rankdugout')
        handler = partial(SimpleHTTPRequestHandler, directory=temp)
        with ThreadingHTTPServer(('127.0.0.1',0), handler) as server:
            thread=Thread(target=server.serve_forever,daemon=True)
            thread.start()
            try:
                yield f'http://127.0.0.1:{server.server_port}/rankdugout/'
            finally:
                server.shutdown()
                thread.join()


def exercise(browser, url, dest, width, height):
    page = browser.new_page(viewport=dict(width=width,height=height))
    page.set_default_timeout(12000)
    errors, requests = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('requestfailed', lambda r: errors.append(r.url))
    page.on('console',lambda x: errors.append(x.text) if x.type in ['warning','error'] else None)
    page.on('response',lambda r: errors.append(r.url) if r.status>=400 else None)
    page.context.on('request',lambda r: requests.append((r.method,r.url)))

    loc=page.locator
    def fits():
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"),width
        assert page.evaluate("""()=>[...document.querySelectorAll('input:not([hidden]),button,select')]
            .every(e=>e.labels?.length||e.textContent.trim()||e.ariaLabel)""")
    page.goto(url)
    expect(loc('#score')).to_have_text('#2–5')
    page.reload()
    expect(loc('#club')).to_have_text('Detroit')
    expect(loc('#grid .miss')).to_have_count(2)
    expect(loc('#explanation')).to_contain_text('27 more wins, but can absorb only 26')
    expect(loc('#ranks button')).to_have_count(4)
    fits()
    page.screenshot(path=dest/f'en-{width}.png',full_page=True)
    page.keyboard.press('Tab')
    expect(loc('#lang')).to_be_focused()
    page.keyboard.press('Enter')
    expect(loc('html')).to_have_attribute('lang','zh-CN')
    expect(loc('#score')).to_have_text('第 2–5 名')
    assert loc('#score').evaluate('''el=>{
        const r=document.createRange()
        r.selectNodeContents(el)
        return r.getClientRects().length===1
    }''')
    fits()
    page.screenshot(path=dest/f'zh-{width}.png',full_page=True)
    loc('#lang').click()
    loc('#ranks button').nth(1).click()
    expect(loc('#scores tr').nth(2)).to_have_class('focus')
    loc('#worst').click()
    expect(loc('#scores tr').last).to_have_class('focus')
    loc('#best').click()
    loc('#math summary').click()
    expect(loc('#steps')).to_contain_text('27 + max')
    loc('#wins').press('Home')
    expect(loc('#score')).to_have_text('#5')
    loc('#grid button').first.press('ArrowRight')
    expect(loc('#wins')).to_have_value('1')
    loc('#grid button').nth(1).press('End')
    expect(loc('#wins')).to_have_value('27')
    loc('#places').select_option('2')
    expect(loc('#possible')).to_have_text('+22')
    loc('#ties').select_option('against')
    expect(loc('#possible')).to_have_text('+23')
    loc('#team').select_option('0')
    expect(loc('#club')).to_have_text('New York')
    loc('#preset').select_option('cup')
    expect(loc('#possible')).to_have_text('+2')
    expect(loc('#guaranteed')).to_have_text('+5')
    loc('#game').select_option('0')
    loc('#aWins').click()
    expect(loc('#context')).to_contain_text('decided here: 1')
    expect(loc('#game option').first).to_contain_text('(2)')
    loc('#undo').click()
    expect(loc('#game option').first).to_contain_text('(3)')
    loc('#bWins').click()
    loc('#reset').click()
    expect(loc('#undo')).to_be_disabled()
    loc('#preset').select_option('final')
    expect(loc('#wins')).to_be_disabled()
    expect(loc('#score')).to_have_text('#2')
    loc('#ties').select_option('favor')
    expect(loc('#score')).to_have_text('#1')
    loc('#preset').select_option('four')
    expect(loc('#explanation')).to_contain_text('6 more wins, but can absorb only 5')
    loc('#edit').click()
    loc('#rawView').click()
    loc('#json').fill('[]')
    loc('#apply').click()
    expect(loc('#problem')).to_contain_text('Expected')
    loc('#cancel').click()
    expect(loc('#club')).to_have_text('Philadelphia')
    loc('#edit').click()
    expect(loc('#left1')).to_have_text('3')
    loc('#pair0-1').fill('2')
    expect(loc('#left1')).to_have_text('4')
    loc('#add').click()
    loc('#name4').fill('Visitors')
    loc('#out4').fill('64')
    loc('#pair1-4').fill('1')
    loc('#apply').click()
    expect(loc('#problem')).to_contain_text('64')
    loc('#drop').click()
    loc('#won1').fill('88')
    loc('#rawView').click()
    assert json.loads(loc('#json').input_value())['teams'][1]['wins']==88
    loc('#formView').click()
    fits()
    loc('#apply').click()
    expect(loc('#record')).to_contain_text('88 + 4')
    # Longest table, forced horizontal scroll and long names.
    large=dict(target=0,places=10,ties='favor',games=[],
               teams=[dict(name='ABCDEFGHIJKLMNOPQRSTUVWXYZ'+str(i),wins=9999,other=64) for i in range(16)])
    loc('#edit').click()
    loc('#rawView').click()
    loc('#json').fill(json.dumps(large))
    loc('#apply').click()
    expect(loc('#grid button')).to_have_count(65)
    for key in ('End','Home','End'):
        loc('#wins').press(key)
        assert page.evaluate('''()=>{
            const rect=s=>document.querySelector(s).getBoundingClientRect()
            const box=rect('#gridbox'),axis=rect('.axis'),col=rect('#grid [aria-pressed=true]')
            return Math.abs(axis.left-box.left)<4&&col.left>=axis.right-1&&col.right<=box.right+1
        }'''),width
    loc('#aWins').click()
    expect(loc('#record')).to_contain_text('10000 + 63')
    fits()
    count=len(requests)
    page.context.set_offline(True)
    loc('#file').set_input_files(dict(name='broken.json',mimeType='application/json',buffer=b'{"teams":[],"teams":[]}'))
    expect(loc('#notice')).to_contain_text('Duplicate')
    loc('#file').set_input_files(ROOT/'examples/east.json')
    expect(loc('#preset')).to_have_value('file')
    expect(loc('#score')).to_have_text('#2–5')
    names=set()
    for control in ('league','audit','bounds','resultsFile','paths'):
        with page.expect_download() as info:
            loc('#'+control).click()
        download=info.value
        name=download.suggested_filename
        names.add(name)
        assert download.path().read_bytes()==(dest/'cli'/name).read_bytes(),name
    assert names=={p.name for p in (dest/'cli').iterdir()}
    assert len(requests)==count
    page.context.set_offline(False)
    for name in WEB:
        if name=='.nojekyll':
            continue
        data=page.evaluate("""async name=>{
            const r=await fetch(name,{cache:'no-store'})
            if(!r.ok) throw Error(name)
            return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await r.arrayBuffer())))
        }""",name)
        assert bytes(data)==sha256((ROOT/name).read_bytes()).digest(),name
    assert not errors,errors
    assert all(m=='GET' and u.startswith(url) for m,u in requests),requests
    page.close()
    print('PASS',width,height,'assets, layout, keyboard, language, rank replay, file privacy, downloads')


if __name__=='__main__':
    output=Path(sys.argv[1]).resolve()
    output.mkdir(parents=True)
    subprocess.run(['node','cli.mjs','export','examples/east.json','27',output/'cli'],cwd=ROOT,
                   check=True,stdout=subprocess.DEVNULL)
    with site('--live' in sys.argv) as base, sync_playwright() as p:
        with p.chromium.launch(executable_path=shutil.which('chromium')) as b:
            print(base,b.version)
            for view in [(1366,900),(390,844),(320,720),(768,1024)]:
                exercise(b,base,output,*view)
