"""Local cross-check of the deployed HTML with the daily assets in this checkout."""
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright,expect
from pathlib import Path
import json

def arch_len(path,key=None):
    d=json.loads(Path(path).read_text())
    return len(d[key]) if key is not None else len(d)

# Oczekiwane liczby zależą od długości archiwów w checkoutcie (przed i po
# regeneracji danych), więc liczymy je z plików zamiast wpisywać na sztywno.
N_ARCH=arch_len('archive/209.json','84')   # lata archiwum ERA5 (Warszawa)
FIRST_YEAR=2025-N_ARCH+1                    # pierwszy rok archiwum
TREND=N_ARCH+1                              # archiwum + bieżący rok 2026
YEAR_OPTIONS=86                             # selektor lat 2026–1941

server=ThreadingHTTPServer(('127.0.0.1',0),SimpleHTTPRequestHandler)
Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
    browser=pw.chromium.launch()
    page=browser.new_page(locale='pl-PL')
    page.on('pageerror',lambda e: print(e))
    page.route('https://raw.githubusercontent.com/**',lambda route:route.abort())
    if not Path('regions.json').exists():
        # A fresh checkout may predate the first NOAA import.
        example=json.loads(Path('data.json').read_text())['Warszawa']
        fixture={n:example for n in json.loads(Path('borders.json').read_text())}
        page.route('http://127.0.0.1:*/regions.json',lambda route:route.fulfill(json=fixture))
    page.goto(f'http://127.0.0.1:{server.server_port}')
    expect(page.locator('#place')).to_contain_text('Warszawa')
    expect(page.locator('#trend button')).to_have_count(TREND)
    expect(page.locator('.filters #other')).to_have_count(0)
    expect(page.locator('#comparison #other')).to_have_count(1)
    expect(page.locator('#versus')).to_be_hidden()
    baseline=page.locator('#delta').inner_text()
    page.select_option('#other','2018')
    expect(page.locator('#versus')).to_contain_text('2018')
    expect(page.locator('#delta')).to_have_text(baseline)
    expect(page.locator('#year')).to_have_value('2026')
    page.select_option('#other','')
    expect(page.locator('#versus')).to_be_hidden()
    page.select_option('#year','2000')
    for city_name in ['Łomża','Warszawa','Łomża','Warszawa']:
        page.locator('#city').fill(city_name)
        page.locator('#matches button').first.click()
        expect(page.locator('#place')).to_contain_text(city_name+' · 2000',timeout=15000)
        expect(page.locator('#year option')).to_have_count(YEAR_OPTIONS)
        expect(page.locator('#year')).to_be_enabled()
        expect(page.locator('#trend button')).to_have_count(TREND)
        expect(page.locator("#gauge span")).to_have_count(5)
        expect(page.locator("#gauge [aria-current]")).to_have_count(1)
        expect(page.locator("#scale span")).to_have_count(5)
        expect(page.locator("#scale")).to_contain_text("Wokół normy")
        page.select_option('#year','2017')
        expect(page.locator('#place')).to_contain_text(city_name+' · 2017')
        page.select_option('#year','2000')
    expect(page.locator('#dryest button')).to_have_count(5)
    expect(page.locator('#wettest button')).to_have_count(5)
    page.locator('#trend button').first.click()
    expect(page.locator('#place')).to_contain_text(str(FIRST_YEAR))
    page.select_option('#year','2026')
    for name in ['Zakopane','Hel','Suwałki','Łomża','Kłodzko']:
        page.locator('#city').fill(name)
        page.locator('#city').press('Enter')
        expect(page.locator('#place')).to_contain_text(name)
        expect(page.locator('#stamp')).to_contain_text('ERA5')
    page.locator('#city').fill('lodz')
    page.locator('#city').press('Enter')
    expect(page.locator('#place')).to_contain_text('Łódź')
    page.select_option('#period','6')
    expect(page.locator('#place')).to_contain_text('Lipiec')
    expect(page.locator('#map g')).to_have_count(16)
    page.locator('#map g[data-i="6"]').focus()
    page.keyboard.press('Enter')
    expect(page.locator('#place')).to_contain_text('mazowieckie')
    expect(page.locator('#stamp')).to_contain_text('NOAA')
    page.select_option('#year','2010')
    expect(page.locator('#mapdate')).to_contain_text('2010',timeout=20000)
    page.select_option('#mode','actual')
    expect(page.locator('#rows tr')).to_have_count(16)
    page.select_option('#other','1997')
    expect(page.locator('#versus')).to_contain_text('1997')
    expect(page.locator('#mapdate')).to_contain_text('2010')
    for width in [1280,768,390,360]:
        page.set_viewport_size(dict(width=width,height=820))
        city = page.locator('#city').bounding_box()
        period = page.locator('#period').bounding_box()
        year=page.locator('#year').bounding_box()
        assert year['y']==period['y'] and city['height']==year['height']==period['height']
        if width>750: assert city['y']==period['y']
        if width >= 768:
            labels = page.locator('.filters label')
            assert labels.first.bounding_box()['y'] == labels.last.bounding_box()['y'], width
        overflow=page.evaluate('''() => [...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth).slice(0,6).map(e=>[e.tagName,e.id,e.className,e.getBoundingClientRect().right])''')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'),(width,overflow)
    for key,unit in [('sun','h'),('wind','km/h'),('temp','°C'),('snow','dni'),('rain','mm')]:
        page.locator('#metrics a[data-key="'+key+'"]').click()
        expect(page.locator('#place')).to_contain_text('mazowieckie · Lipiec 2010')
        expect(page.locator('#observed')).to_contain_text(unit)
        expect(page.locator('#versus')).to_contain_text('1997')
        expect(page.locator('#map g')).to_have_count(16,timeout=20000)
        exp=arch_len('archive/province-6.json')+1 if key=='rain' else arch_len(f'climate/{key}/p6.json')+1
        expect(page.locator('#trend button')).to_have_count(exp)
        expect(page.locator("#gauge span")).to_have_count(5)
        expect(page.locator("#gauge [aria-current]")).to_have_count(1)
        expect(page.locator("#scale span")).to_have_count(5)
        expect(page.locator("#scale")).to_contain_text("Wokół normy")
        page.locator('#city').fill('Warszawa')
        page.locator('#city').press('Enter')
        expect(page.locator('#place')).to_contain_text('Warszawa')
        page.select_option('#year','2026')
        page.select_option('#period','0')
        expect(page.locator('#observed')).to_contain_text(unit)
        if key=='snow':
            expect(page.locator('#stamp')).to_contain_text('ERA5-Land')
            expect(page.locator('#delta')).not_to_contain_text('%')
            expect(page.locator('#amount')).to_contain_text('1 cm')
        if key=='temp':
            expect(page.locator('#delta')).not_to_contain_text('%')
            expect(page.locator('#place')).to_contain_text('Warszawa · Styczeń 2026')
            bars=page.locator('#trend .column').evaluate_all('''columns => columns.map(c=>{
                const i=c.querySelector("i")
                const zero=parseFloat(c.style.getPropertyValue("--zero"))
                return [parseFloat(i.style.bottom)-zero,parseFloat(i.style.height)]
            })''')
            assert any(offset < -1 for offset,height in bars)
            assert all(abs(offset)<.01 or abs(offset+height)<.01 for offset,height in bars)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'),key
        page.select_option('#year','2010')
        page.select_option('#period','6')
        page.locator('#map g[data-i="6"]').focus()
        page.keyboard.press('Enter')
        expect(page.locator('#place')).to_contain_text('mazowieckie')
    from urllib.parse import urlencode
    # Check the three different archive boundaries and clearing comparisons.
    for metric,place,first in [('rain','Warszawa',1941),('rain','woj. mazowieckie',1979),('snow','Warszawa',1950)]:
        params=urlencode(dict(miasto=place,parametr=metric,rok=first,porownaj=2025))
        page.goto(f'http://127.0.0.1:{server.server_port}/?{params}')
        expect(page.locator('#place')).to_contain_text(place+' · '+str(first))
        expect(page.locator('#year')).to_have_value(str(first))
        expect(page.locator('#trend button')).to_have_count(2027-first)
        expect(page.locator('#versus')).to_contain_text('2025')
        expect(page.locator('#other option[value=""]')).to_be_enabled()
        page.select_option('#other','')
        expect(page.locator('#versus')).to_be_hidden()
        expect(page.locator('#year')).to_have_value(str(first))
        if first>1941:
            for field in ('year','other'):
                expect(page.locator(f'#{field} option[value="{first-1}"]')).to_be_disabled()
        if first==1941:
            expect(page.locator('#mapdate')).to_contain_text('od 1979')
        else:
            expect(page.locator('#map g')).to_have_count(16,timeout=20000)
    page.route('**/archive/province-6.json',lambda route:route.abort())
    page.goto(f'http://127.0.0.1:{server.server_port}/?rok=2026&parametr=rain')
    expect(page.locator('.intro')).to_contain_text('normy wieloletniej z lat 1991–2020')
    expect(page.locator('#retryMap')).to_be_visible()
    expect(page.locator('#map g[data-i]')).to_have_count(16)
    expect(page.locator('#rows tr')).to_have_count(16)
    page.select_option('#year','1980')
    expect(page.locator('#retryMap')).to_be_visible()
    expect(page.locator('#map g[data-i]')).to_have_count(15)
    page.unroute('**/archive/province-6.json')
    page.locator('#retryMap').click()
    expect(page.locator('#map g[data-i]')).to_have_count(16)
    page.select_option('#year','1941')
    expect(page.locator('#map path')).to_have_count(16)
    page.locator('#firstMapYear').click()
    expect(page.locator('#year')).to_have_value('1979')
    expect(page.locator('#map g[data-i]')).to_have_count(16)
    # Mapa powiatowa pokrywy snieznej (dane lokalne, raw.githubusercontent zablokowany)
    if Path('climate/snow/powiat-map.json').exists():
        pj=json.loads(Path('powiats.json').read_text(encoding='utf-8'))
        terc0=sorted(pj)[0]
        page.goto(f'http://127.0.0.1:{server.server_port}/?parametr=snow&mapa=powiaty')
        expect(page.locator('#map g')).to_have_count(380,timeout=30000)
        expect(page.locator('#rows tr')).to_have_count(380)
        expect(page.locator('#mapTitle')).to_contain_text('powiatach')
        expect(page.locator('#maptop')).to_contain_text('Powiat')
        page.locator('#map g[data-i="0"]').focus()
        page.keyboard.press('Enter')
        expect(page.locator('#place')).to_contain_text('pow.',timeout=20000)
        expect(page.locator('#trend button')).to_have_count(arch_len(f'climate/snow/{terc0}.json')+1)
        expect(page.locator('#year option[value="1949"]')).to_be_disabled()
        expect(page.locator('#year option[value="1950"]')).to_be_enabled()
        page.select_option('#year','2023')
        expect(page.locator('#place')).to_contain_text('2023')
        page.select_option('#maplevel','woj')
        expect(page.locator('#map g')).to_have_count(16,timeout=20000)
        expect(page.locator('#maptop')).to_contain_text('Województwo')
        page.select_option('#maplevel','powiaty')
        expect(page.locator('#map g')).to_have_count(380,timeout=30000)
    else:
        print('Pominieto test mapy powiatowej: brak climate/snow/powiat-map.json (dane powstaja w snow.yml po merge)')
    browser.close()
server.shutdown()
