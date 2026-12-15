#!/usr/bin/env python3
"""Wording guard (Lee, Dec 14): the app says "device", never "phone", except for phone NUMBERS and brand names.

Usage: python3 guard/devicewording.py   (from the repo root)
Lists every user-visible string (same reader as uistrings.py, comments skipped) that still says phone. Exit code 1 if any.
"""
import os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from uistrings import TEXT, QUOTED

OK = re.compile(r"phone numbers?|phone number|pharmacy phone|iphones?|smartphone", re.I)
WORD = re.compile(r"(?<![.\w])phones?\b(?!\s*(:|\|\||\?|\)))", re.I)  # the word, not d.phone / phone: / phone ||

def visible(src):
    src = re.sub(r"\{/\*[\s\S]*?\*/\}", '', src)
    src = re.sub(r"/\*[\s\S]*?\*/", '', src)
    src = re.sub(r"(^|\s)//[^\n]*", r"\1", src)
    out = set()
    for m in TEXT.finditer(src):
        out.add(' '.join(m.group(1).split()))
    for m in QUOTED.finditer(src):
        if ' ' in m.group(2):  # ids and keys like 'doc-phone' have no space
            out.add(' '.join(m.group(2).split()))
    return out

bad = set()
for d, _, files in os.walk('src'):
    for f in files:
        if f.endswith(('.js', '.jsx')):
            for t in visible(open(os.path.join(d, f), encoding='utf8').read()):
                if '${' not in t and WORD.search(OK.sub('', t)):
                    bad.add(f'{f}: {t}')
for t in sorted(bad):
    print('SAYS PHONE:', t)
print(f'{len(bad)} string(s) say phone instead of device.')
sys.exit(1 if bad else 0)
