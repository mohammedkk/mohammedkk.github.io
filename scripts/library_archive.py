#!/usr/bin/env python3
"""Owner-only local archive for PDF originals and protected references.

Run on the owner's computer in a local clone, never on GitHub Actions.
Example:
  python scripts/library_archive.py
  python scripts/library_archive.py --pdf "C:/Books/owned.pdf" --id my-book --ar "عنوان" --en "Title" --rights "Owned by department; protected viewing allowed" --protect

Requires Python, Pillow, cryptography and pdftoppm only for --protect.
The original and the key stay outside the repository.
"""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
from datetime import datetime, timezone

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path, default=Path.home() / "Desktop" / "EE-Hub-Library")
    parser.add_argument("--pdf", type=Path)
    parser.add_argument("--id")
    parser.add_argument("--ar")
    parser.add_argument("--en")
    parser.add_argument("--rights", help="Describe the actual license or permission")
    parser.add_argument("--protect", action="store_true", help="Only for works whose rights permit protected redistribution")
    a = parser.parse_args()
    repo = Path(__file__).resolve().parents[1]
    archive = a.archive.expanduser().resolve()
    if archive == repo or repo in archive.parents:
        parser.error("Archive must be outside this Git repository.")
    originals, keys = archive / "PDF Originals", archive / "Private Keys"
    originals.mkdir(parents=True, exist_ok=True)
    keys.mkdir(parents=True, exist_ok=True)
    if not a.pdf:
        if a.protect: parser.error("--protect requires a PDF")
        print(f"Private local archive created: {archive}")
        return
    src = a.pdf.expanduser().resolve()
    if not src.is_file() or src.suffix.lower() != ".pdf": parser.error("Choose a local PDF.")
    with src.open("rb") as f:
        if f.read(5) != b"%PDF-": parser.error("Not a valid PDF header.")
    if not a.rights: parser.error("Record the permission or license with --rights.")
    if a.protect and (not a.id or not a.ar or not a.en or not a.id.replace("-","").isalnum()):
        parser.error("--protect requires a unique --id, --ar and --en.")
    if a.protect and ((repo / "manuals" / a.id).exists() or (keys / (a.id + ".key.json")).exists()):
        parser.error("ID already exists; choose a new ID to preserve the prior release.")
    digest = hashlib.file_digest(src.open("rb"), "sha256").hexdigest()
    target = originals / (digest[:16] + "-" + src.name)
    if not target.exists(): shutil.copy2(src, target)
    with target.open("rb") as f:
        if hashlib.file_digest(f,"sha256").hexdigest() != digest: raise RuntimeError("Archive checksum mismatch.")
    with (archive / "manifest.jsonl").open("a", encoding="utf-8") as f:
        f.write(json.dumps({"file":target.name,"sha256":digest,"rights":a.rights,"date":datetime.now(timezone.utc).isoformat(),"protectedId":a.id if a.protect else None},ensure_ascii=False)+"\n")
    print("Archived and verified:", target)
    if a.protect:
        subprocess.run([sys.executable,str(repo/"scripts"/"build_manual.py"),str(target),a.id,a.ar,a.en,str(keys)],check=True)
        print("Publish only manuals/ encrypted .bin files and metadata; never commit the PDF or private key. Activate through the existing owner-only manual page.")
if __name__=="__main__": main()
