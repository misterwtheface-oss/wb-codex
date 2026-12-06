"""Build the Wanderburg Codex's shipped data + assets from the sibling ../_wb_extract datamine.

usage: python tools/build_data.py [--strict] [--force]

In:   ../_wb_extract/data/app/*.json (built there by tools/build_app_data.py: every reference already resolved)
      ../_wb_extract/assets/sprites/<file>.png (cut by tools/datamine/unity_sprites.py)
      ../_wb_extract/assets/unity_project/ExportedProject/Assets/Font/ (Atkinson Hyperlegible: the game's UI face)
Out:  data/data.js          window.WB = {...} (SPEC § 3; the only data file the app loads)
      data/provenance.json  every shipped asset -> its source file in the extract
      assets/icons/ (lossless WebP), assets/ui/ (game UI frames, lossless), assets/fonts/ (woff2 subsets),
      precache-list.json
Guards (A-provenance-guards): dangling ids between kinds, duplicate ids, art that does not exist, data over budget are
errors; every path in data.js exists and has provenance. --strict exits non-zero on any error.
"""
import hashlib
import json
import os
import re
import sys

APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WS = os.path.dirname(APP)
X = os.path.join(WS, '_wb_extract')
DATA = os.path.join(X, 'data', 'app')
sys.path.insert(0, os.path.join(WS, 'tools', 'app'))
from assets import Shipper  # noqa: E402

STRICT = '--strict' in sys.argv
sh = Shipper(APP, X, force='--force' in sys.argv)
errors = sh.errors
BUDGET = 1_800_000   # data.js raw bytes


def load(name):
    with open(os.path.join(DATA, f'{name}.json'), encoding='utf-8') as f:
        return json.load(f)


vehicles, bonus, modules, upgrades = load('vehicles'), load('bonus_sheets'), load('modules'), load('upgrades')
artifacts, enemies, biomes, quests = load('artifacts'), load('enemies'), load('biomes'), load('quests')
unlockables, tags, mech = load('unlockables'), load('tags'), load('mechanics')

# ---- art --------------------------------------------------------------------------------------------------------
icon_cache = {}


def icon(fn, what):
    if not fn:
        return None
    if fn not in icon_cache:
        src = f'assets/sprites/{fn}'
        if not os.path.isfile(os.path.join(X, src)):
            errors.append(f'{what}: sprite file {fn} missing')
            icon_cache[fn] = None
        else:
            key = re.sub(r'[^A-Za-z0-9_-]+', '_', os.path.splitext(fn)[0]).strip('_')
            icon_cache[fn] = sh.ver(sh.ship(src, 'icons', name=key, size=256))
    return icon_cache[fn]


for kind, rows in (('module', modules), ('artifact', artifacts), ('unlockable', unlockables), ('tag', tags)):
    for r in rows:
        r['icon'] = icon(r.get('icon'), f'{kind} {r.get("id")}')

# Game UI pieces (UI survey: ../_wb_extract/data/census/ui_contact.png + ui_borders.json; 9-slice border 546/2048 = 26.67%)
UI = {'panel': '9SliceButton_012', 'panelFlat': '9SliceButton_015', 'inset': '9SliceButton_009',
      'frameDark': '9SliceButton_021', 'panelLight': '100', 'btnRed': '9SliceButton_002_007', 'btnRound': '9SliceButton_030',
      'studs': '9SliceButton_019', 'header': '9SliceButton_044', 'skull': '9SliceButton_023', 'close': '9SliceButton_022',
      'arrow': '9SliceButton_011'}
ui = {}
for k, v in UI.items():
    ui[k] = sh.ver(sh.ship(f'assets/sprites/WanderburgUI_UI_Iteration3_{v}.png', 'ui', name=k, size=512))
for k, v in {'tier0': 'Frame_Tier0_002', 'tier1': 'Frame_Tier1_002', 'tier2': 'Frame_Tier2_002', 'tier3': 'Frame_Tier3_003',
             'hpBar': 'HPHUD_HPBar_003', 'nitroBar': 'HPHUD_NitroBar_006', 'barBg': 'HPHUD_BG_003'}.items():
    ui[k] = sh.ver(sh.ship(f'assets/sprites/{v}.png', 'ui', name=k, size=512))

KEEP = ''.join(chr(c) for c in range(0x20, 0x7f)) + '–—‘’“”…×·°%÷≤≥±→←↑↓√∞ÀÁÂÄÇÈÉÊËÍÎÏÑÓÔÖÚÛÜßàáâäçèéêëíîïñóôöúûü'
FONT_DIR = 'assets/unity_project/ExportedProject/Assets/Font'


def font(src, name):
    """subset to Latin + punctuation, woff2 (fontTools); provenance -> the original font file"""
    from fontTools import subset
    full = os.path.join(X, FONT_DIR, src)
    rel = f'assets/fonts/{name}.woff2'
    if not os.path.isfile(full):
        errors.append(f'missing font {src}')
        return None
    out = os.path.join(APP, rel)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    if sh.force or not os.path.isfile(out) or os.path.getmtime(out) < os.path.getmtime(full):
        opts = subset.Options()
        opts.flavor = 'woff2'
        opts.layout_features = ['*']
        f = subset.load_font(full, opts)
        s = subset.Subsetter(opts)
        s.populate(text=KEEP)
        s.subset(f)
        subset.save_font(f, out, opts)
    sh.prov[rel] = f'{FONT_DIR}/{src}'
    return sh.ver(rel)


fonts = {'regular': font('Atkinson-Hyperlegible-Regular-102.otf', 'Atkinson-Regular'),
         'bold': font('Atkinson-Hyperlegible-Bold-102.otf', 'Atkinson-Bold')}

# ---- guards: ids and cross references -----------------------------------------------------------------------------
def ids(rows, what):
    seen = set()
    for r in rows:
        if r['id'] in seen:
            errors.append(f'duplicate {what} id {r["id"]}')
        seen.add(r['id'])
    return seen


V, B, M, U = ids(vehicles, 'vehicle'), {b['id'] for b in bonus}, ids(modules, 'module'), ids(upgrades, 'upgrade')
A, E, UL = ids(artifacts, 'artifact'), ids(enemies, 'enemy'), {u['id'] for u in unlockables}
ids(biomes, 'biome')
ids(quests, 'quest')
for v in vehicles:
    for c in (v['choiceA'], v['choiceB']):
        if c and c not in B:
            errors.append(f'vehicle {v["id"]}: bonus sheet {c} unknown')
for m in modules:
    for ref in m['seed'] + m['legendary'] + [x for p in m['special'] for x in p if x] + \
            [x for ch in m['chains'].values() for x in ch]:
        if ref not in U:
            errors.append(f'module {m["id"]}: upgrade {ref} unknown')
for u in upgrades:
    for n in u['next']:
        if n not in U:
            errors.append(f'upgrade {u["id"]}: next {n} unknown')
for b in biomes:
    for s in b['stages']:
        for e in s['pool'] + s['overtimePool'] + ([s['boss']] if s['boss'] else []):
            if e not in E:
                errors.append(f'biome {b["id"]}: agent {e} unknown')
for q in quests:
    if q.get('unlocksItem') and q['unlocksItem'] not in UL:
        errors.append(f'quest {q["id"]}: unlockable {q["unlocksItem"]} unknown')

# ---- write --------------------------------------------------------------------------------------------------------
out = {'vehicles': vehicles, 'bonus': bonus, 'modules': modules, 'upgrades': upgrades, 'artifacts': artifacts,
       'enemies': enemies, 'biomes': biomes, 'quests': quests, 'unlockables': unlockables, 'tags': tags,
       'mech': mech, 'ui': ui, 'fonts': fonts}


def walk(o):
    if isinstance(o, dict):
        for v in o.values():
            yield from walk(v)
    elif isinstance(o, list):
        for v in o:
            yield from walk(v)
    elif isinstance(o, str) and o.startswith('assets/'):
        yield o


sh.check(walk(out))
body = json.dumps(out, ensure_ascii=False, separators=(',', ':'))
out_v = hashlib.md5(body.encode('utf-8')).hexdigest()[:8]
js = f'window.WB={{"v":"{out_v}",' + body[1:] + ';\n'
if len(js.encode('utf-8')) > BUDGET:
    errors.append(f'data.js {len(js.encode("utf-8")):,} bytes over budget {BUDGET:,}')
for e in errors[:40]:
    print('ERROR', e)
if len(errors) > 40:
    print(f'... {len(errors) - 40} more errors')
if errors and STRICT:
    sys.exit(1)
os.makedirs(os.path.join(APP, 'data'), exist_ok=True)
with open(os.path.join(APP, 'data', 'data.js'), 'w', encoding='utf-8', newline='\n') as f:
    f.write(js)

urls = sorted(set(walk(out)) | {f'data/data.js?v={hashlib.md5(js.encode("utf-8")).hexdigest()[:8]}'})
with open(os.path.join(APP, 'precache-list.json'), 'w', encoding='utf-8', newline='\n') as f:
    json.dump({'v': hashlib.md5('\n'.join(urls).encode()).hexdigest()[:8], 'urls': urls}, f, indent=0)
    f.write('\n')
sh.write_provenance()
print(f'vehicles {len(vehicles)} | modules {len(modules)} | upgrades {len(upgrades)} | artifacts {len(artifacts)} | '
      f'enemies {len(enemies)} | biomes {len(biomes)} | quests {len(quests)} | icons {sum(1 for v in icon_cache.values() if v)} | '
      f'ui {len(ui)} | assets {len(sh.prov)} | errors {len(errors)}')
print(f'data.js {len(js.encode("utf-8")):,} bytes (budget {BUDGET:,})')
stamp = os.path.join(WS, 'tools', 'app', 'stamp_cache.py')
if os.path.isfile(stamp) and os.path.isfile(os.path.join(APP, 'index.html')):
    os.system(f'python "{stamp}" "{APP}"')
