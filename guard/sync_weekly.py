#!/usr/bin/env python3
"""Copy the weekly report code from src/lib into the notify-family function, so the Sunday notification and the
card in the app always say the same thing. Run from the repository root after changing any of these files:
src/lib/dates.js, src/lib/checks.js, src/lib/periods.js, src/lib/weekly.js. tests/weeklysync.test.mjs fails if the
copy is out of date.

The block goes between the two marker lines in supabase/functions/notify-family/index.ts, wrapped so its names
never clash with the function's own. (A single file, so it can still be pasted into the Supabase editor.)"""
import re, sys, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
FN = ROOT / 'supabase/functions/notify-family/index.ts'
START = '// ---- weekly report: generated from src/lib by guard/sync_weekly.py, do not edit by hand ----'
END = '// ---- end of generated weekly report ----'
PARTS = ['dates.js', 'checks.js', 'periods.js', 'weekly.js']


def strip(src):
    src = re.sub(r"^import [^\n]*\n", '', src, flags=re.M)
    src = re.sub(r'^export (default )?', '', src, flags=re.M)
    return src.strip()


def block():
    body = '\n\n'.join(f'// from src/lib/{p}\n' + strip((ROOT / 'src/lib' / p).read_text()) for p in PARTS)
    return f"{START}\nconst WEEKLY = (() => {{\n{body}\n\nreturn {{ weeklyReport, weeklyPush, lastWeek, dayKey, addDays }}\n}})()\n{END}"


def main():
    text = FN.read_text()
    new = block()
    if START in text:
        text = text[:text.index(START)] + new + text[text.index(END) + len(END):]
    else:
        anchor = '// ------------------------------------------------------------ wording ----'
        text = text.replace(anchor, new + '\n\n' + anchor, 1)
    if '--check' in sys.argv:
        cur = FN.read_text()
        ok = START in cur and cur[cur.index(START):cur.index(END) + len(END)] == new
        print('weekly copy up to date' if ok else 'weekly copy OUT OF DATE: run python3 guard/sync_weekly.py')
        sys.exit(0 if ok else 1)
    FN.write_text(text)
    print('weekly copy written')


main()
