"""Regenerate src/modules.ts from the design pack's modules.py.
Usage: python3 -I scripts/gen-modules.py /path/to/phase2/source/modules.py"""
import importlib.util, json, sys, pathlib
PERM = {'dashboard':'workspace:view','compose':'post:view','studio':'design:create','campaigns':'campaign:view','calendar':'post:view','media':'media:view','channels':'channel:view','ai':'ai:use','approvals':'post:view','inbox':'inbox:view','analytics':'analytics:view','seo':'seo:view','geo':'contact:view','notifications':'workspace:view','billing':'billing:view','team':'member:view','brand':'brandkit:view','security':'audit:view','settings':'workspace:view','admin':'platform:admin','video':'design:create','clients':'client:manage'}
spec = importlib.util.spec_from_file_location('m', sys.argv[1]); m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
d = [dict(id=x['id'], n=x['n'], name=x['name'], group=x['group'], permission=PERM[x['id']], tabs=[dict(slug=m.slug(t), label=t) for t in x['tabs']], purpose=x['purpose'], rules=x['rules']) for x in m.MODULES]
out = pathlib.Path(__file__).resolve().parent.parent / 'src' / 'modules.ts'
head = out.read_text().split('export const MODULES')[0]
tail = out.read_text().split('as const satisfies')[1]
out.write_text(head + 'export const MODULES: readonly ModuleDef[] = ' + json.dumps(d, ensure_ascii=False, indent=2) + ' as const satisfies' + tail)
print('modules', len(d), 'tabs', sum(len(x['tabs']) for x in d))
