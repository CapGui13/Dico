from pathlib import Path
import json, re, traceback
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
AUDIT=ROOT/'audit'
AUDIT.mkdir(exist_ok=True)
SCRIPTS=['jess-runtime.js','jess-source-closure-v90.js','jess-source-closure-v91.js','jess-route-provenance-v92.js','external-hints.js','external-runtime.js']
html=re.sub(r'<script\s+src="[^"]+"></script>','',(ROOT/'index.html').read_text(encoding='utf-8'))
results=[]

def record(name, passed, detail=''):
    results.append({'name':name,'passed':bool(passed),'detail':detail})
    if not passed:
        raise AssertionError(f'{name}: {detail}')

def boot(page):
    errors=[]
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.set_content(html, wait_until='domcontentloaded')
    for f in SCRIPTS:
        page.add_script_tag(content=(ROOT/f).read_text(encoding='utf-8'))
    page.evaluate('window.__JESS_EXTERNAL_READY__=true')
    page.add_script_tag(content=(ROOT/'app.js').read_text(encoding='utf-8'))
    page.wait_for_timeout(120)
    return errors

def desktop_gate(browser):
    page=browser.new_page(viewport={'width':1366,'height':650})
    errors=boot(page)
    record('Desktop: démarrage en Séq à 2 / Mixte', page.evaluate("state.mode==='2' && state.sourceMode==='mixed'"), str(page.evaluate('state')))
    record('Desktop: 4 filtres source visibles', page.locator('.sourceModeBtn').count()==4, str(page.locator('.sourceModeBtn').count()))

    page.fill('#manual','1T toto 1K')
    page.click('#applyManual')
    record('Desktop: parser strict ne modifie pas la séquence invalide', page.evaluate('state.seq.length===0'), str(page.evaluate('state.seq')))
    err=page.locator('#manualError').text_content() or ''
    record('Desktop: parser strict signale le fragment', 'toto' in err and 'non reconnu' in err, err)

    page.fill('#manual','1T 1K 1SA')
    page.click('#applyManual')
    record('Desktop: saisie manuelle valide normalisée', page.evaluate("JSON.stringify(state.seq)===JSON.stringify(['1♣','1♦','1SA'])"), str(page.evaluate('state.seq')))

    page.click('#sourceChailley')
    record('Desktop: mode Chailley visible et actif', page.evaluate("state.sourceMode==='chailley'") and 'active' in (page.locator('#sourceChailley').get_attribute('class') or ''), page.locator('#sourceChailley').get_attribute('class') or '')
    page.click('#sourceMixed')
    record('Desktop: retour Mixte', page.evaluate("state.sourceMode==='mixed'"), str(page.evaluate('state.sourceMode')))

    # Créer un undo en mode 2, puis vérifier qu'il ne traverse pas le changement de mode.
    page.click('#clear')
    page.locator('[data-bid="1♣"]').click()
    page.locator('[data-bid="1♦"]').click()
    record('Desktop: undo actif dans son contexte', not page.locator('#undo').is_disabled(), '')
    page.click('#mode4Top')
    record('Desktop: changement 2→4 vide la séquence', page.evaluate("state.mode==='4' && state.seq.length===0"), str(page.evaluate('state')))
    record('Desktop: undo ancien mode désactivé', page.locator('#undo').is_disabled(), '')
    record('Desktop: restauration cross-mode impossible', page.evaluate('restoreUndoSnapshot()===false && state.seq.length===0'), str(page.evaluate('state.seq')))

    # Les routes Pass initiales doivent être accessibles avec les deux donneurs.
    cls=page.locator('.special.pass').get_attribute('class') or ''
    record('Desktop: Passe initial éclairé, donneur Nous', 'knownNext' in cls, cls)
    page.click('#dealerThem')
    cls=page.locator('.special.pass').get_attribute('class') or ''
    record('Desktop: Passe initial éclairé, donneur Eux', 'knownNext' in cls, cls)
    page.click('#dealerUs')

    # Reproducteur Drury en clics réels : Passe – Passe – 1♥ – Passe – 2♣.
    for bid in ['Passe','Passe','1♥','Passe','2♣']:
        sel='.special.pass' if bid=='Passe' else f'[data-bid="{bid}"]'
        page.locator(sel).click()
        page.wait_for_timeout(15)
    record('Desktop: Drury jouable sur 4 sièges', page.evaluate("state.seq.join(' – ')==='Passe – Passe – 1♥ – Passe – 2♣'"), str(page.evaluate('state.seq')))
    essential=page.locator('#essentialCard').inner_text()
    record('Desktop: sens Drury rendu après clic', 'Drury' in essential, essential[:300])

    before=page.evaluate('JSON.stringify(state.seq)')
    page.click('#invertDealer')
    after=page.evaluate('JSON.stringify(state.seq)')
    record('Desktop: inversion donneur conserve la séquence', before==after, f'{before} -> {after}')
    page.click('#invertDealer')

    # Le rendu ne doit pas ramener l'utilisateur en haut lors d'un clic programmatique.
    page.evaluate("document.body.style.minHeight='1800px'; window.scrollTo(0,420)")
    y0=page.evaluate('window.scrollY')
    page.evaluate("document.querySelector('[data-bid=\"3♣\"]')?.click()")
    page.wait_for_timeout(80)
    y1=page.evaluate('window.scrollY')
    record('Desktop: pas de saut vertical au rerender', abs(y1-y0)<=2, f'{y0}->{y1}')

    page.screenshot(path=str(AUDIT/'V93_BROWSER_DESKTOP.png'), full_page=True)
    record('Desktop: aucune exception JS', not errors, '; '.join(errors))
    page.close()

def mobile_gate(browser):
    page=browser.new_page(viewport={'width':390,'height':844}, device_scale_factor=1)
    errors=boot(page)
    geom=page.evaluate('({innerWidth:window.innerWidth,scrollWidth:document.documentElement.scrollWidth})')
    record('Mobile: pas de débordement horizontal initial', geom['scrollWidth']<=geom['innerWidth']+1, str(geom))
    record('Mobile: filtre Chailley accessible', page.locator('#sourceChailley').is_visible(), '')
    page.click('#mode4Top')
    record('Mobile: sélecteur donneur visible en Séq à 4', page.locator('#dealerCampRow').is_visible(), '')
    cls=page.locator('.special.pass').get_attribute('class') or ''
    record('Mobile: Passe initial éclairé', 'knownNext' in cls, cls)
    page.fill('#manual','1SA Passe 2C Passe 2P')
    page.click('#applyManual')
    record('Mobile: saisie manuelle fonctionne', page.evaluate("state.seq.join(' – ')==='1SA – Passe – 2♥ – Passe – 2♠'"), str(page.evaluate('state.seq')))
    page.click('#sourceJess')
    record('Mobile: filtre Jess actif', page.evaluate("state.sourceMode==='jess'"), '')
    geom=page.evaluate('({innerWidth:window.innerWidth,scrollWidth:document.documentElement.scrollWidth})')
    record('Mobile: pas de débordement après interactions', geom['scrollWidth']<=geom['innerWidth']+1, str(geom))
    tablefit=page.evaluate('''() => {const w=document.querySelector('.auctionWrap')?.getBoundingClientRect(); if(!w)return false; return [...document.querySelectorAll('.auctionHead.four > *, .auctionCols.four > *, .auctionCols.four button.bid')].every(el=>{const r=el.getBoundingClientRect();return r.left>=w.left-1 && r.right<=w.right+1})}''')
    record('Mobile: les 4 colonnes de table restent entièrement visibles', tablefit, '')
    page.screenshot(path=str(AUDIT/'V93_BROWSER_MOBILE.png'), full_page=True)
    record('Mobile: aucune exception JS', not errors, '; '.join(errors))
    page.close()

status='PASS'
error_text=''
try:
    with sync_playwright() as p:
        browser=p.chromium.launch(headless=True, executable_path='/usr/bin/chromium', args=['--no-sandbox'])
        desktop_gate(browser)
        mobile_gate(browser)
        browser.close()
except Exception:
    status='FAIL'
    error_text=traceback.format_exc()

payload={
    'version':'V93_P2_UX_BROWSER_GATE',
    'engine':'Chromium headless via Playwright; local source files injected into an in-memory document because direct file:// navigation is blocked by the execution policy',
    'status':status,
    'passed':sum(1 for r in results if r['passed']),
    'total':len(results),
    'checks':results,
    'error':error_text
}
(AUDIT/'V93_BROWSER_GATE.json').write_text(json.dumps(payload,ensure_ascii=False,indent=2),encoding='utf-8')
text=[f"V93 BROWSER GATE — {status}",f"{payload['passed']}/{payload['total']} contrôles OK",payload['engine'],'']
for r in results:text.append(('[OK] ' if r['passed'] else '[FAIL] ')+r['name']+((' — '+r['detail']) if r['detail'] else ''))
if error_text:text+=['',error_text]
(ROOT/'tests'/'V93_BROWSER_GATE_RESULTS.txt').write_text('\n'.join(text)+'\n',encoding='utf-8')
print('\n'.join(text))
raise SystemExit(0 if status=='PASS' else 1)
