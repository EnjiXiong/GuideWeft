"""Fetch public upstream files at a pinned revision; never consult credentials."""
import hashlib
import json
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
lock = json.loads((ROOT / "upstream-lock.json").read_text())
records = []
for entry in lock["files"]:
    path = entry["path"]
    url = f'https://raw.githubusercontent.com/{lock["repository"]}/{lock["commit"]}/{path}'
    target = ROOT / "vendor" / "WebEyeTrack" / path
    data = target.read_bytes() if target.exists() else urlopen(url, timeout=45).read()
    blob = hashlib.sha1(f"blob {len(data)}\0".encode() + data).hexdigest()
    if len(data) != entry["size"] or blob != entry["gitBlobSha"]:
        raise SystemExit(f"Integrity check failed: {path}")
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(data)
    records.append({"path": path, "sha256": hashlib.sha256(data).hexdigest(), "bytes": len(data)})
(ROOT / "artifacts").mkdir(exist_ok=True)
(ROOT / "artifacts" / "download-integrity.json").write_text(json.dumps({
    "commit": lock["commit"], "files": records
}, indent=2) + "\n")
print(f"Verified {len(records)} files ({sum(r['bytes'] for r in records):,} bytes).")
