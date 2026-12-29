"""Makes server/core.js, the rules the bot plays by. Run it after every change in scripts/ or tools/rules.js:

    python tools/core.py

It copies the lines about prices, prizes and chances out of scripts/game.js, adds tools/rules.js, and writes the result to server/core.js.
So the page and the bot count with the same lines. Then it writes two kinds of marks:
- the mark of the new core.js into scripts/game.js (BUILD), because a page with another mark than the bot can't play
- a mark after the address of every script in index.html (?v=…), so browsers load a changed script at once and not an old copy
Commit all changed files together. With --check it changes nothing and only says whether everything is up to date.
"""
import hashlib, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STUB = '''/* Made by tools/core.py from scripts/game.js and tools/rules.js, don't edit. The prices, prizes and chances of MathUP, the same lines the page runs */
'use strict';
const window = { LOOTUP_CONFIG: {}, LOOTUP_DATA: globalThis.DATA }, crypto = {};   // DATA: the files from assets/data/, game.py puts them in
class TextEncoder { encode(s) { return Uint8Array.from(unescape(encodeURIComponent(String(s))), c => c.charCodeAt(0)); } }
class TextDecoder { decode(b) { return decodeURIComponent(escape(String.fromCharCode(...b))); } }
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const btoa = s => { let o = ''; for (let i = 0; i < s.length; i += 3) { const n = s.charCodeAt(i) << 16 | (s.charCodeAt(i + 1) || 0) << 8 | (s.charCodeAt(i + 2) || 0); o += B64[n >> 18] + B64[n >> 12 & 63] + (i + 1 < s.length ? B64[n >> 6 & 63] : '=') + (i + 2 < s.length ? B64[n & 63] : '='); } return o; };
const atob = s => { let o = '', n = 0, k = 0; for (const c of s.replace(/=+$/, '')) { const v = B64.indexOf(c); if (v < 0) throw new Error('base64'); n = n << 6 | v; k += 6; if (k >= 8) { k -= 8; o += String.fromCharCode(n >> k & 255); } } return o; };
let S;
const meId = () => S.me;
'''
# Copied from the page: everything between these two lines (the second one is left out)
SPANS = [
    ('const D = window.LOOTUP_DATA;', 'const FAQ = '),
    ('const LOOKS = ', 'const START = () =>'),
    ('const sha256 = (() => {', 'let S = LIVE'),
    ('/* Cases made by players.', 'refresh();\nstack = '),
    ('const IDS = Object.keys(GIFTS)', 'async function shareText'),
]
# whole functions
FUNCS = ['function drawFrom(', 'function upEntry(', 'function calc(']
# single lines
LINES = ['const log = ', 'const hash = ', 'const look = ', 'const offer = ', 'const best = ', 'const caseBy = ', 'const giftBy = ',
         'const clamp = ', 'const rnd = ', 'const priceOf = ', 'const newGift = ', 'const left = ', 'const freeOk = ', 'const step = ',
         'const onSale = ', 'const jackpots = ', 'const worthOf = ', 'const cents = ']


def core(page, rules):
    """The text of core.js"""
    if '\n    const D = window.LOOTUP_DATA;' in page:      # a formatter has indented everything inside LOOTUP_RUN
        page = re.sub(r'(?m)^    ', '', page)
    def at(start):
        i = page.find('\n' + start)
        if i < 0:
            sys.exit(f'scripts/game.js has no line that starts with: {start}')
        if page.find('\n' + start, i + 1) >= 0:
            sys.exit(f'scripts/game.js has more than one line that starts with: {start}')
        return i + 1
    out = [STUB]
    for a, b in SPANS:
        i = at(a)
        out.append(page[i:page.index('\n' + b, i) + 1])
    for a in FUNCS:
        i = at(a)
        out.append(page[i:page.index('\n}\n', i) + 3])
    for a in LINES:
        i = at(a)
        out.append(page[i:page.index('\n', i) + 1])
    return ''.join(out) + rules


def mark(text):
    return hashlib.sha256(text.encode()).hexdigest()[:10]


def main():
    def read(name):
        with open(os.path.join(ROOT, name), encoding='utf-8', newline='') as f:
            return f.read()

    def write(name, text):
        with open(os.path.join(ROOT, name), 'w', encoding='utf-8', newline='') as f:
            f.write(text)
    game = read('scripts/game.js')
    new = core(game, read('tools/rules.js'))
    game, n = re.subn(r"(BUILD = ')[0-9a-f]{10}(')", rf'\g<1>{mark(new)}\g<2>', game)
    if n != 1:
        sys.exit("scripts/game.js must have the line BUILD = '…' once")

    def stamp(m):
        return f'src="{m[1]}?v={mark(game if m[1] == "scripts/game.js" else read(m[1]))}"'
    files = {'server/core.js': new, 'scripts/game.js': game, 'index.html': re.sub(r'src="(scripts/[\w-]+\.js)(?:\?v=\w*)?"', stamp, read('index.html'))}
    old = [name for name, text in files.items() if read(name) != text]
    if not old:
        print('Everything is up to date,', mark(new))
    elif '--check' in sys.argv:
        sys.exit(f'Not up to date: {", ".join(old)}. Run: python tools/core.py')
    else:
        for name in old:
            write(name, files[name])
        print(f'Written: {", ".join(old)}. Version of the rules: {mark(new)}')


if __name__ == '__main__':
    main()
