"""Compare bytes in a built app with the locally sealed FRAME web assets."""
from hashlib import sha256
from pathlib import Path
import json

def check_assets(read, manifest_path=Path('bundle-integrity.json')):
    seal=json.loads(manifest_path.read_text())
    for name,expected in seal['assets'].items():
        if name.startswith('.'):
            continue  # Web hosting only, Xcode and aapt may discard this file
        actual=sha256(read(name)).hexdigest()
        if actual!=expected:
            raise ValueError(f'Packaged web asset differs from the build: {name}')
    return {key:seal[key] for key in ('version','build','shell')}
