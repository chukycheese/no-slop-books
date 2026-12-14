#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
EXT_DIR="$ROOT_DIR/extension"
DIST_DIR="${DIST_DIR:-$ROOT_DIR/dist}"

python3 - <<'PY' "$EXT_DIR"
import json, pathlib, sys

ext_dir = pathlib.Path(sys.argv[1])
manifest_path = ext_dir / "manifest.json"
manifest = json.loads(manifest_path.read_text(encoding="utf-8"))

assert manifest.get("manifest_version") == 3, "manifest_version must be 3"
version = manifest.get("version")
assert version, "version missing in manifest.json"
assert manifest.get("permissions") == ["storage"], f"unexpected permissions: {manifest.get('permissions')}"

for section in ("icons", "action"):
    if section == "icons":
        icon_map = manifest.get("icons", {})
    else:
        icon_map = manifest.get("action", {}).get("default_icon", {})
    for size, rel in icon_map.items():
        target = ext_dir / rel
        assert target.is_file(), f"missing icon for {size}: {target}"

for locale in ("ko", "en"):
    msg_path = ext_dir / "_locales" / locale / "messages.json"
    msgs = json.loads(msg_path.read_text(encoding="utf-8"))
    desc = msgs["extDesc"]["message"]
    assert len(desc) <= 132, f"{locale} extDesc exceeds 132 chars ({len(desc)})"

print(f"Manifest OK (v{version})")
PY

VERSION="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1], encoding="utf-8"))["version"])' "$EXT_DIR/manifest.json")"
mkdir -p "$DIST_DIR"
OUT_ZIP="$DIST_DIR/no-slop-books-v${VERSION}.zip"
rm -f "$OUT_ZIP"

(
  cd "$EXT_DIR"
  zip -r "$OUT_ZIP" . \
    -x "*.DS_Store" \
    -x "__MACOSX/*" \
    -x "Thumbs.db" \
    -x "*.map"
)

echo "Packaged: $OUT_ZIP ($(du -h "$OUT_ZIP" | cut -f1))"
unzip -l "$OUT_ZIP"
