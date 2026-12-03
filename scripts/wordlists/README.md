# Word lists

Built from [SCOWL](https://github.com/en-wl/wordlist) (`data/scowl-pre.txt`, release `rel-2026.02.25`). Licence: `SCOWL-COPYRIGHT`.

- **Answers**: common words (SCOWL size ≤ 35), preferred British (-ise) spelling, base words only, minus `exclude-answers.txt` and `blocked-answers.sha256`.
- **Allowed guesses**: any British word up to size 85, minus `blocked-all.sha256`.

Offensive words are kept as SHA-256 hashes so the repo has no plain list of them (this hides them from casual reading, not from someone determined). To block a word, add its hash:

```bash
python3 -I scripts/wordlists/build.py --hash <word> >> scripts/wordlists/blocked-answers.sha256   # or blocked-all.sha256
```

Then rebuild:

```bash
curl -sfLo /tmp/scowl/scowl-pre.txt --create-dirs https://raw.githubusercontent.com/en-wl/wordlist/rel-2026.02.25/data/scowl-pre.txt
python3 -I scripts/wordlists/parse_scowl.py /tmp/scowl/scowl-pre.txt /tmp/scowl/words.json
python3 -I scripts/wordlists/build.py /tmp/scowl/words.json api/src/words
```

Changing the answers list reorders future puzzles (past answers are stored in the database, so history is unaffected).
