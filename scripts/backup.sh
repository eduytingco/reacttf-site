#!/usr/bin/env bash
# Pull live data from api.reacttf.org, convert to CSV, and commit if changed.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
DATA_DIR="$ROOT_DIR/static/data"

PAGES_API="https://api.reacttf.org/pages.php?format=json"
MEDIA_API="https://api.reacttf.org/media.php"

echo "Fetching pages from $PAGES_API ..."
curl -sf "$PAGES_API" -o "$DATA_DIR/pages.json"

echo "Fetching media from $MEDIA_API ..."
curl -sf "$MEDIA_API" | node -e "
  const d = JSON.parse(require('fs').readFileSync('/dev/stdin','utf8'));
  const out = Array.isArray(d) ? { entries: d } : d;
  require('fs').writeFileSync('$DATA_DIR/media.json', JSON.stringify(out, null, 2) + '\n');
"

echo "Converting pages JSON → CSV ..."
node "$SCRIPT_DIR/json2csv.js"

echo "Converting media JSON → CSV ..."
node "$SCRIPT_DIR/media-json2csv.js"

cd "$ROOT_DIR"

if git diff --quiet static/data/pages.csv static/data/pages.json \
                    static/data/media.csv static/data/media.json; then
  echo "No changes — backup is current."
  exit 0
fi

echo "Changes detected — committing backup ..."
git add static/data/pages.csv static/data/pages.json \
        static/data/media.csv static/data/media.json
git commit -m "Backup: $(date '+%Y-%m-%d %H:%M') data from live API"
echo "Done. Run 'git push' to push the backup."
