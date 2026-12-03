"""Parse SCOWL scowl-pre.txt into British (-ise) 5-letter words with metadata.

Usage: python3 -I parse_scowl.py <scowl-pre.txt> <out.json>
Source: https://github.com/en-wl/wordlist (data/scowl-pre.txt), see SCOWL-COPYRIGHT.
"""

import json, re, sys
from collections import defaultdict

LEVELS = {'': 0, '.': 1, '=': 2, '?': 3, 'v': 4, '~': 5, 'V': 6, '-': 7, '@': 8, 'x': 9}
VARIANT_RE = re.compile(r'^(?:[ABZCD_][.=?v~V\-@x]?(?: |$))+(?:\{\d+\})?$')
BAD_POS = {'abbr', 'pre', 'suf', 'x', 'i'}
WORD_RE = re.compile(r'^[a-z]{5}$')

def split_top(s, sep=', '):
    out, depth, cur, i = [], 0, '', 0
    while i < len(s):
        if s[i] == '(':
            depth += 1
        elif s[i] == ')':
            depth -= 1
        if depth == 0 and s.startswith(sep, i):
            out.append(cur); cur = ''; i += len(sep); continue
        cur += s[i]; i += 1
    out.append(cur)
    return out

def parse_variants(text):
    """'A Bv C' -> {'A':4? ...} spelling -> level"""
    res = {}
    for tok in text.replace('{', ' {').split():
        if tok.startswith('{'):
            continue
        res[tok[0]] = min(res.get(tok[0], 99), LEVELS.get(tok[1:], 9))
    return res

def british_level(variants, group_has_b):
    """Variant level for British -ise, or None if not British."""
    if not variants:
        return 0
    levels = [lvl for sp, lvl in variants.items() if sp == 'B' or sp == '_' or (sp == 'Z' and not group_has_b)]
    return min(levels) if levels else None

words = {}  # word -> dict(size, level, lemma, annotations, offensive, pos)

def add(word, size, level, is_lemma, annot, offensive, pos, usage):
    word_clean = word.rstrip('*-@~!†')
    annot = annot or word[len(word_clean):]
    if not WORD_RE.match(word_clean):
        return
    w = words.setdefault(word_clean, dict(size=99, level=99, lemma=False, derived=False, annot=set(), offensive=False, pos=set(), usage=set()))
    better = (size, level) < (w['size'], w['level'])
    w['size'] = min(w['size'], size); w['level'] = min(w['level'], level)
    w['lemma'] = w['lemma'] or is_lemma
    w['derived'] = w['derived'] or not is_lemma
    if annot and better: w['annot'] = set(annot)
    elif not annot and better: w['annot'] = set()
    w['offensive'] = w['offensive'] or offensive
    if pos: w['pos'].add(pos)
    if usage: w['usage'].add(usage)

def process_group(lines):
    parsed = []
    for line in lines:
        line = re.sub(r' #.*$', '', line)
        info, rest = line.split(': ', 1)
        # Size blocks look like '35 AU [extra] 70 [3of6]'; skip blocks for other regions.
        size = None
        for m in re.finditer(r'(\d+)((?: [A-Z]{2})?)', info):
            if m.group(2).strip() in ('', 'GB'):
                size = int(m.group(1)); break
        if size is None:
            continue
        variants = {}
        first, _, after = rest.partition(': ')
        if VARIANT_RE.match(first) or first == '+':
            variants = parse_variants(first) if first != '+' else {}
            rest = after
        lemma_info, _, derived = rest.partition(': ')
        parsed.append((size, variants, lemma_info, derived))
    group_has_b = any('B' in v for _, v, _, _ in parsed)
    for size, variants, lemma_info, derived in parsed:
        level = british_level(variants, group_has_b)
        if level is None:
            continue
        m = re.match(r'^(.+?)(?: <([^>]*)>)?(?: \{[^}]*\})?(?: \(([^)]*)\))?$', lemma_info)
        lemma, posfull, usage = m.group(1), m.group(2) or '', m.group(3) or ''
        pos, _, posclass = posfull.partition('/')
        if pos in BAD_POS or posclass.rstrip('?') in {'abbr'} :
            continue
        offensive = bool(re.search(r'offensive|vulgar|derogatory|slur', usage))
        if lemma != '-':
            add(lemma.lstrip('-@!'), size, level, True, '', offensive, pos, usage)
        if not derived:
            continue
        for entry in split_top(derived):
            entry = entry.strip()
            if entry in ('', '-'):
                continue
            if entry.startswith('(') and entry.endswith(')'):
                for alt in entry[1:-1].split(' | '):
                    dinfo, sep, w = alt.rpartition(': ')
                    lvl = level
                    if sep:
                        sp = re.match(r'^([ABZCD_]?)(.*)$', dinfo.strip())
                        if sp.group(1) and sp.group(1) not in ('B', '_') and not (sp.group(1) == 'Z' and not group_has_b):
                            continue
                        lvl = max(level, LEVELS.get(sp.group(2), 9))
                    add(w.strip(), size, lvl, False, '', offensive, pos, usage)
            else:
                add(entry, size, level, False, '', offensive, pos, usage)

group = []
for raw in open(sys.argv[1], encoding='utf-8'):
    line = raw.rstrip('\n')
    if line.startswith('#'):
        continue
    if not line.strip():
        if group: process_group(group)
        group = []
        continue
    group.append(line)
if group: process_group(group)

out = {w: dict(d, annot=sorted(d['annot']), pos=sorted(d['pos']), usage=sorted(d['usage'])) for w, d in words.items()}
json.dump(out, open(sys.argv[2], 'w'), indent=0, sort_keys=True)
print(len(out), 'five-letter British words parsed')
