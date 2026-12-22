"""Simulate a v27 family database and verify the first-start backup and restart."""
import os,sqlite3,subprocess,tempfile
from pathlib import Path
server=Path(__file__).resolve().parents[1]/'server'
with tempfile.TemporaryDirectory() as tmp:
 path=Path(tmp)/'family.sqlite'
 con=sqlite3.connect(path)
 con.executescript("""
 CREATE TABLE cards(id TEXT PRIMARY KEY,family TEXT,kind TEXT,title TEXT,day TEXT,who TEXT,ingredients TEXT,done INTEGER,author TEXT,rev INTEGER);
 INSERT INTO cards VALUES ('f1','f','task','Утренний рюкзак','2026-12-22','','',0,'a',2);
 """)
 con.close()
 env=dict(os.environ,BOGDA_DATA=tmp,BOGDA_ORIGIN='http://localhost:8787',BOGDA_OLLAMA_MODEL='')
 for n in range(2):
  proc=subprocess.Popen(['node','app.mjs'],cwd=server,env=env,stdout=subprocess.PIPE,text=True)
  try:assert 'BOGDA' in proc.stdout.readline()
  finally:proc.terminate();proc.wait(timeout=6)
 copies=list(Path(tmp).glob('before-v28-*.sqlite'))
 assert len(copies)==1
 for db in [path,copies[0]]:
  con=sqlite3.connect(db)
  assert con.execute('PRAGMA quick_check').fetchone()==('ok',)
  assert con.execute('SELECT title,rev FROM cards').fetchone()==('Утренний рюкзак',2)
  assert bool(con.execute("SELECT name FROM sqlite_master WHERE name='availability'").fetchone())==(db==path)
  con.close()
 print('PASS: verified upgrade snapshot, original card and restart')
