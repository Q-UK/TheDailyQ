#!/usr/bin/env python3
"""Builds the Teams app package for the Daily Q bot.

Usage: python3 teams/build.py <bot app (client) ID> [app URL]
Writes teams/dist/the-daily-q-teams.zip, ready to upload in the Teams admin centre.
"""
import json, re, sys, zipfile
from pathlib import Path
from urllib.parse import urlparse

here = Path(__file__).parent
if len(sys.argv) < 2 or not re.fullmatch(r"[0-9a-fA-F-]{36}", sys.argv[1]):
    sys.exit(__doc__)
bot_id = sys.argv[1].lower()
app_url = (sys.argv[2] if len(sys.argv) > 2 else "https://brave-desert-0bd136403.8.azurestaticapps.net").rstrip("/")

text = (here / "manifest.template.json").read_text()
text = text.replace("{{BOT_APP_ID}}", bot_id).replace("{{APP_URL}}", app_url).replace("{{APP_HOST}}", urlparse(app_url).hostname)
json.loads(text)  # fail early on a broken template

out = here / "dist" / "the-daily-q-teams.zip"
out.parent.mkdir(exist_ok=True)
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    z.writestr("manifest.json", text)
    z.write(here / "color.png", "color.png")
    z.write(here / "outline.png", "outline.png")
print(out)
