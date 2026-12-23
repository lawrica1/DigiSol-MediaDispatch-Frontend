#!/usr/bin/env python3
"""Imports the released DigiSol template library v1.0 into this package (provenance script, run by hand).

Sources (project files, read-only):
  design pack v1.0 bundle   mediadispatch/phase2/source/cslib/  (cs-lib-data.json, r4.js, r4.css, fonts.css, audit4.js)
  220 master templates       mediadispatch/creative-studio/phase4/templates/*.json  (slots, locks, approvals, alt text)
  approved vector logo       mediadispatch/brand/logo/DigiSol-Group-logo-96x49-frame.svg

Usage: python3 scripts/import-library.py /mnt/project-files/mediadispatch
Writes data/library.json, data/meta.json and assets/*. The renderer files are copied byte for byte.
"""
import hashlib, json, os, shutil, sys

root = sys.argv[1] if len(sys.argv) > 1 else '/mnt/project-files/mediadispatch'
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
cslib = os.path.join(root, 'phase2/source/cslib')
tpl_dir = os.path.join(root, 'creative-studio/phase4/templates')

bundle = json.load(open(os.path.join(cslib, 'cs-lib-data.json'), encoding='utf-8'))
masters = []
for m in bundle['lib']:
    t = json.load(open(os.path.join(tpl_dir, m['id'] + '.json'), encoding='utf-8'))
    m = dict(m)
    m['version'] = t['version']
    m['status'] = t['status']
    m['colour_variants'] = t['colour_variants']
    m['workspace'] = t['workspace']
    m['slots'] = t['slots']
    m['locked'] = t['locked']
    m['alt_text'] = t.get('alt_text') or {}
    m['captions'] = t.get('captions') or []
    ap = t.get('approval') or {}
    m['approval'] = {k: ap[k] for k in ('cvo', 'sales', 'pidgin') if k in ap}
    masters.append(m)

os.makedirs(os.path.join(here, 'data'), exist_ok=True)
json.dump(masters, open(os.path.join(here, 'data/library.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
meta = {k: bundle[k] for k in ('fm', 'units', 'fams', 'acts', 'kits', 'stats')}
json.dump(meta, open(os.path.join(here, 'data/meta.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))

os.makedirs(os.path.join(here, 'assets'), exist_ok=True)
sums = {}
for f in ('r4.js', 'r4.css', 'fonts.css'):
    shutil.copyfile(os.path.join(cslib, f), os.path.join(here, 'assets', f))
    sums[f] = hashlib.sha256(open(os.path.join(cslib, f), 'rb').read()).hexdigest()
shutil.copyfile(os.path.join(root, 'brand/logo/DigiSol-Group-logo-96x49-frame.svg'), os.path.join(here, 'assets/logo.svg'))
sums['logo.svg'] = hashlib.sha256(open(os.path.join(here, 'assets/logo.svg'), 'rb').read()).hexdigest()
json.dump({'library': '1.0', 'masters': len(masters), 'sha256': sums}, open(os.path.join(here, 'data/provenance.json'), 'w'), indent=2)
print(len(masters), 'masters;', len(meta['fm']), 'formats;', len(meta['kits']), 'kits')
