#!/usr/bin/env bash
# Swap home-screen, favicon and notification icons between regular and Christmas variants.
# Usage: scripts/set-seasonal-icons.sh xmas|regular [--dry-run]
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
ACTION="${1:-}"
DRY=0
for a in "$@"; do [ "$a" = "--dry-run" ] && DRY=1; done
if [ "$ACTION" != "xmas" ] && [ "$ACTION" != "regular" ]; then
  echo "Usage: $0 xmas|regular [--dry-run]" >&2
  exit 2
fi

if [ "$ACTION" = "xmas" ]; then
  for f in icon-192-xmas.png icon-512-xmas.png apple-touch-icon-xmas.png favicon-32-xmas.png favicon-xmas.svg; do
    [ -f "$f" ] || { echo "Missing $f — cannot swap to Christmas icons." >&2; exit 1; }
  done
fi

DEFAULT_Q="?v=2"
if grep -q 'wordle-masters' manifest.json 2>/dev/null; then DEFAULT_Q="?v=3"; fi

export ACTION DRY DEFAULT_Q
python3 - << 'ENDPY'
import os, re, sys
from pathlib import Path

action = os.environ["ACTION"]
dry = os.environ["DRY"] == "1"
default_q = os.environ["DEFAULT_Q"]

files = ["index.html", "manifest.json", "sw.js"]
existing = [p for p in files if Path(p).exists()]
combined = "\n".join(Path(p).read_text() for p in existing)

def last_query(pattern):
    ms = re.findall(pattern, combined)
    return ("?" + ms[-1]) if ms else default_q

q = {
    "favicon.svg": last_query(r"favicon\.svg\?v=([0-9A-Za-z._-]+)"),
    "favicon-32.png": last_query(r"favicon-32\.png\?v=([0-9A-Za-z._-]+)"),
    "apple-touch-icon.png": last_query(r"apple-touch-icon\.png\?v=([0-9A-Za-z._-]+)"),
    "icon-192.png": last_query(r"icon-192\.png\?v=([0-9A-Za-z._-]+)"),
    "icon-512.png": last_query(r"icon-512\.png\?v=([0-9A-Za-z._-]+)"),
}

pairs = [
    (f"favicon.svg{q['favicon.svg']}", "favicon-xmas.svg"),
    (f"favicon-32.png{q['favicon-32.png']}", "favicon-32-xmas.png"),
    (f"apple-touch-icon.png{q['apple-touch-icon.png']}", "apple-touch-icon-xmas.png"),
    (f"icon-192.png{q['icon-192.png']}", "icon-192-xmas.png"),
    (f"icon-512.png{q['icon-512.png']}", "icon-512-xmas.png"),
]

def to_xmas(text):
    def sub(m):
        name = m.group("name")
        for reg, xmas in pairs:
            if reg.split("?")[0] == name:
                return xmas
        return m.group(0)
    return re.sub(
        r"(?P<name>favicon\.svg|favicon-32\.png|apple-touch-icon\.png|icon-192\.png|icon-512\.png)(?:\?v=[0-9A-Za-z._-]+)?",
        sub,
        text,
    )

def to_regular(text):
    for reg, xmas in pairs:
        text = text.replace(xmas, reg)
    return text

changed_any = False
for name in existing:
    p = Path(name)
    old = p.read_text()
    new = to_xmas(old) if action == "xmas" else to_regular(old)
    if new == old:
        print(f"unchanged {name}")
        continue
    changed_any = True
    if dry:
        print(f"would update {name}")
        old_refs = re.findall(r"(?:favicon[0-9A-Za-z._?-]+|apple-touch-icon[0-9A-Za-z._?-]+|icon-\d+[0-9A-Za-z._?-]+)", old)
        new_refs = re.findall(r"(?:favicon[0-9A-Za-z._?-]+|apple-touch-icon[0-9A-Za-z._?-]+|icon-\d+[0-9A-Za-z._?-]+)", new)
        for a, b in zip(old_refs, new_refs):
            if a != b:
                print(f"  {a}  ->  {b}")
    else:
        p.write_text(new)
        print(f"updated {name}")
print("already-in-desired-state" if not changed_any else ("dry-run-ok" if dry else "changed"))
ENDPY
