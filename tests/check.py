"""Full local release check. Use a free port 8787 and pass the previous START.html."""
import os,sys,subprocess,shutil
from pathlib import Path
root=Path(__file__).resolve().parents[1]
previous=Path(sys.argv[1]).resolve() if len(sys.argv)==2 else None
os.chdir(root)
if not previous or not previous.is_file():
 raise SystemExit('Usage: python tests/check.py /path/to/previous/START.html')
if not os.getenv('BROWSER'):
 from playwright.sync_api import sync_playwright
 with sync_playwright() as pw:
  if Path(pw.chromium.executable_path).exists():os.environ['BROWSER']=pw.chromium.executable_path
  elif shutil.which('chromium'):os.environ['BROWSER']=shutil.which('chromium')
def run(*args):
 print('Checking',args[1],flush=True)
 subprocess.run(args,check=True,timeout=160)
paths=[Path(f) for f in ['START.html','mobile/assets/index.html','web/index.html','web/sw.js']]
before=[f.read_bytes() for f in paths]
run(sys.executable,'build.py')
assert before==[f.read_bytes() for f in paths],'Generated files were stale. Inspect the updated build before publishing.'
for f in (root/'server').glob('*js'):run('node','--check',str(f))
run('node','tests/rotation.mjs')
run('node','tests/bots.mjs')
run('node','tests/support.mjs')
run('node','tests/guardrails.mjs')
for test in ['upgrade','account31','passwords','network','week','concierge','handoff','scenarios','studio','life','release','smoke','ical','guide','channels','deploy','personal','year','pilot']:
 run(sys.executable,'tests/'+test+'.py')
run(sys.executable,'tests/migrate.py',str(previous))
run(sys.executable,'tests/site.py')
print('PASS: reproducible build, Node syntax and 25 suites')
