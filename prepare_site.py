"""Build an allowlisted web root in a new or empty directory."""
from pathlib import Path
from shutil import copyfile
import sys

root = Path(__file__).resolve().parent
def build(dest):
    dest.mkdir(parents=True, exist_ok=True)
    if any(dest.iterdir()):
        raise ValueError('Select an empty output directory')
    (dest / 'app').mkdir()
    for name in ['index.html', 'site.js', 'site.css', 'config.js']:
        copyfile(root / 'landing' / name, dest / name)
    for name in ['icon.svg', 'sunset.webp', 'fonts/OFL.txt',
                 'fonts/onest-latin-wght-normal.woff2', 'fonts/onest-cyrillic-wght-normal.woff2']:
        copyfile(root / 'design' / name, dest / Path(name).name)
    for name in ['index.html', 'sw.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png']:
        copyfile(root / 'web' / name, dest / 'app' / name)
    copyfile(root / 'START.html', dest / 'BOGDA.html')
    copyfile(root / 'web' / '_headers', dest / '_headers')

if __name__ == '__main__':
    build(Path(sys.argv[1]))
