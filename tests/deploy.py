from pathlib import Path
import sys, sqlite3, tempfile
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'deploy'))
from run import settings, backup, integrity

base = ['BOGDA_HOST=home.myfamily.ru', 'FAMILY_HOST=family.myfamily.ru']
tg = ['TELEGRAM_BOT_TOKEN=123:token', 'TELEGRAM_WEBHOOK_SECRET=' + 'a'*48]
mx = ['MAX_BOT_TOKEN=456', 'MAX_WEBHOOK_SECRET=' + 'b'*48]
assert settings(base)['MAX_BOT_TOKEN'] == ''
settings(base + tg + mx + ['MAX_BOT_URL=https://max.ru/our_bot'])
for lines in [[], base + base, base[:1] + ['FAMILY_HOST=home.myfamily.ru'],
              ['BOGDA_HOST=bad..ru', base[1]], ['BOGDA_HOST=home.example.org', base[1]],
              base + tg[:1], base + ['BAD_HOST=x'], base + ['MAX_BOT_TOKEN=$KEY'],
              base + tg + ['TELEGRAM_BOT_URL=https://t.me.fake.ru/bot'],
              base + mx[:1] + ['MAX_WEBHOOK_SECRET=' + '_'*48],
              base + tg + mx[:1] + ['MAX_WEBHOOK_SECRET=' + 'a'*48]]:
    try:
        settings(lines)
    except ValueError:
        continue
    raise AssertionError('bad configuration accepted')

with tempfile.TemporaryDirectory() as d:
    folder = Path(d)
    src = folder / 'fake.sqlite'
    db = sqlite3.connect(src)
    for t in ['people', 'cards', 'sessions', 'codes']:
        db.execute(f'CREATE TABLE {t}(id TEXT)')
    db.close()
    calls = []
    def compose(*args, capture=False, output=None):
        calls.append(args)
        if capture:
            return '/var/lib/bogda/backup-12-abcd.sqlite\n'
        if output:
            output.write(src.read_bytes())
    backup(compose, folder / 'out')
    assert calls[-1][3] == 'rm'
    integrity(folder / 'out' / 'backup-12-abcd.sqlite')
    src.write_bytes(b'')
    try:
        backup(compose, folder / 'broken')
    except ValueError:
        assert calls[-1][3] == 'cat'
    else:
        raise AssertionError('bad snapshot accepted')
print('PASS: deploy settings, secret separation, export and rejection of invalid backup')

import subprocess, os
with tempfile.TemporaryDirectory() as d:
    db = sqlite3.connect(':memory:')
    db.executescript('CREATE TABLE botlinks(id); INSERT INTO botlinks VALUES (2); CREATE TABLE sessions(id); INSERT INTO sessions VALUES (1); CREATE TABLE codes(id); CREATE TABLE cards(id); INSERT INTO cards VALUES (44);')
    def restore():
        return subprocess.run(['node', Path(__file__).resolve().parents[1]/'deploy/restore.cjs'],
                              env={**os.environ, 'BOGDA_DATA':d}, input=db.serialize(), capture_output=True)
    assert restore().returncode == 0
    assert restore().returncode != 0
    restored = sqlite3.connect(Path(d) / 'family.sqlite')
    assert restored.execute('SELECT * FROM cards').fetchall() == [(44,)]
    assert restored.execute('SELECT * FROM sessions').fetchall() == []
    assert restored.execute("SELECT * FROM codes").fetchall() == []
    assert restored.execute('SELECT * FROM botlinks').fetchall() == []
    restored.close()
    db.close()
print('PASS: restore, invalidate sessions, refuse overwriting data')
