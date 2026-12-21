#!/usr/bin/env python3
"""Protected lab manual: a PDF becomes encrypted page pictures that only the reader at /exam/manual.html can show.

    python3 scripts/build_manual.py MANUAL.pdf ID "عنوان الملزمة" "Manual title" [KEY_DIR]

Writes manuals/ID/meta.json and manuals/ID/pNNN.bin (WebP pages, each AES-256-GCM with its own IV) into the
site, and the key to KEY_DIR/ID.key.json (default ~/manual-keys). The key never goes into the repository:
the owner imports it once from the reader page, which stores it in Firestore manualKeys/ID of the exam
project, where only approved students, teachers and the owner can read it. No PDF is ever published.
"""
import base64, io, json, os, secrets, subprocess, sys, tempfile, glob
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from PIL import Image

pdf, mid, ar, en = sys.argv[1:5]
keydir = sys.argv[5] if len(sys.argv) > 5 else os.path.expanduser("~/manual-keys")
assert mid.replace("-", "").isalnum(), "ID: letters, digits and - only"
site = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = os.path.join(site, "manuals", mid)
os.makedirs(out, exist_ok=True)
for f in glob.glob(os.path.join(out, "p*.bin")): os.remove(f)
key = AESGCM.generate_key(bit_length=256); g = AESGCM(key)
b64 = lambda b: base64.urlsafe_b64encode(b).decode().rstrip("=")
pages = []
with tempfile.TemporaryDirectory() as tmp:
    subprocess.run(["pdftoppm", "-r", "150", "-png", pdf, os.path.join(tmp, "p")], check=True)
    for i, f in enumerate(sorted(glob.glob(os.path.join(tmp, "p*.png"))), 1):
        im = Image.open(f).convert("RGB")
        if im.width > 1400: im = im.resize((1400, round(im.height * 1400 / im.width)), Image.LANCZOS)
        buf = io.BytesIO(); im.save(buf, "WEBP", quality=80)
        iv = secrets.token_bytes(12)
        open(os.path.join(out, f"p{i:03d}.bin"), "wb").write(g.encrypt(iv, buf.getvalue(), mid.encode()))
        pages.append({"iv": b64(iv), "w": im.width, "h": im.height})
meta = {"id": mid, "title": {"ar": ar, "en": en}, "pages": pages, "v": secrets.token_hex(4)}
json.dump(meta, open(os.path.join(out, "meta.json"), "w"), ensure_ascii=False)
idx_path = os.path.join(site, "manuals", "index.json")
idx = json.load(open(idx_path)) if os.path.exists(idx_path) else []
idx = [m for m in idx if m["id"] != mid] + [{"id": mid, "title": meta["title"], "n": len(pages)}]
json.dump(idx, open(idx_path, "w"), ensure_ascii=False, indent=1)
os.makedirs(keydir, exist_ok=True)
kp = os.path.join(keydir, f"{mid}.key.json")
json.dump({"id": mid, "title": meta["title"], "k": b64(key), "v": meta["v"]}, open(kp, "w"), ensure_ascii=False)
print(f"{len(pages)} pages -> manuals/{mid}/ ; key -> {kp} (keep private, import it from /exam/manual.html?m={mid})")
