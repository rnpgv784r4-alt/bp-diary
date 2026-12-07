#!/usr/bin/env python3
"""Removed-text guard: lists every user-visible string in OLD_SRC that is missing from NEW_SRC.

Usage: python3 guard/uistrings.py <old src dir> <new src dir>
Every string it prints must be an intentional change named to Lee; anything else is a regression.
Exit code 1 if anything was removed.
"""
import os, re, sys

TEXT = re.compile(r">([^<>{}]*[A-Za-z][^<>{}]*)<")
QUOTED = re.compile(r"(['\"`])((?:(?!\1)[^\\\n]|\\.){4,}?)\1")

def strings(root):
    out = set()
    for d, _, files in os.walk(root):
        for f in files:
            if not f.endswith(('.js', '.jsx')):
                continue
            s = open(os.path.join(d, f), encoding='utf8').read()
            for m in TEXT.finditer(s):
                t = ' '.join(m.group(1).split())
                if len(t) >= 3:
                    out.add(t)
            for m in QUOTED.finditer(s):
                t = m.group(2)
                # keep things that read like UI text: a space and a letter, not class lists or paths
                if ' ' in t and re.search(r'[A-Za-z]{3}', t) and not re.search(r'(^|\s)(flex|mt-|mb-|px-|py-|text-|rounded|bg-|border|min-h|w-full|items-|gap-)', t) and '/' not in t[:2]:
                    out.add(' '.join(t.split()))
    return out

if __name__ == '__main__':
    old, new = strings(sys.argv[1]), strings(sys.argv[2])
    gone = sorted(old - new)
    for t in gone:
        print('REMOVED:', t)
    print(f'{len(gone)} string(s) removed, {len(new - old)} added.')
    sys.exit(1 if gone else 0)
