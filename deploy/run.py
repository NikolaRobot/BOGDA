"""Run from a single trusted, private .env file with no shell expansion."""
from pathlib import Path
import argparse
import os
import re
import sqlite3
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
BOTS = {'TELEGRAM': 't.me', 'MAX': 'max.ru'}
KEYS = {'BOGDA_HOST', 'FAMILY_HOST', 'DEEPSEEK_API_KEY'} | {p + '_' + k for p in BOTS
        for k in ('BOT_TOKEN', 'WEBHOOK_SECRET', 'BOT_URL')}


def require(condition, error):
    if not condition:
        raise ValueError(error)


def settings(lines):
    data = {}
    for n, line in enumerate(lines, start=1):
        if not line.strip() or line.startswith('#'):
            continue
        key, sep, val = line.partition('=')
        require(sep and key in KEYS and key not in data, f'Ошибка имени или повтор в строке {n}')
        require(not re.search(r'[\s$#"\x00-\x1f\x7f\x27\\]', val), f'Ошибка значения в строке {n}')
        data[key] = val
    env = {key: data.get(key, '') for key in KEYS}
    for key in ('BOGDA_HOST', 'FAMILY_HOST'):
        host = env[key]
        require(len(host) <= 253 and re.fullmatch(r'(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}', host)
                and not re.search(r'(^|\.)example\.(com|org|net)$', host), 'Укажите собственный домен в ' + key)
    require(env['BOGDA_HOST'] != env['FAMILY_HOST'], 'Нужны два разных домена')
    secrets = set()
    for bot, domain in BOTS.items():
        token = env[bot + '_BOT_TOKEN']
        secret = env[bot + '_WEBHOOK_SECRET']
        url = env[bot + '_BOT_URL']
        if not any((token, secret, url)):
            continue
        require(token and not re.search(r'[?/]', token) and re.fullmatch(r'[A-Za-z0-9-]{32,128}' if bot == 'MAX'
                else r'[A-Za-z0-9_-]{32,128}', secret), 'Проверьте токен и секрет ' + bot)
        require(token != secret and not secrets.intersection([token, secret]), 'Ключи должны быть разными')
        secrets.update([token, secret])
        require(not url or re.fullmatch('https://' + re.escape(domain) + r'/[A-Za-z0-9_-]+', url),
                'Проверьте ссылку ' + bot)
    return env


def integrity(path):
    db = sqlite3.connect(path.resolve().as_uri() + '?mode=ro&immutable=1', uri=True)
    try:
        require(db.execute('PRAGMA quick_check').fetchall() == [('ok',)], 'Повреждённая копия')
        tables = {x[0] for x in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        require({'cards', 'people', 'sessions'} <= tables, 'Неизвестная структура базы')
    finally:
        db.close()


def backup(compose, folder):
    path = compose('exec', '-T', 'family', 'node', 'app.mjs', 'backup', capture=True).strip()
    require(re.fullmatch('/var/lib/bogda/backup-[0-9]+-[a-f0-9-]+[.]sqlite', path), 'Не найден снимок')
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    out = folder / Path(path).name
    with out.open('xb') as f:
        compose('exec', '-T', 'family', 'cat', path, output=f)
    integrity(out)
    compose('exec', '-T', 'family', 'rm', '--', path)
    print('Копия проверена', out)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('command', choices=['check', 'up', 'owner', 'admin', 'status', 'backup', 'stop', 'restore'])
    parser.add_argument('--snapshot', type=Path)
    parser.add_argument('--directory', type=Path, default=ROOT.parent / 'bogda-backups')
    args = parser.parse_args()
    envfile = ROOT / '.env'
    require(envfile.is_file(), 'Создайте .env из deploy/example.env')
    require(os.name != 'posix' or envfile.stat().st_mode & 0o077 == 0, 'Выполните chmod 600 .env')
    env = settings(envfile.read_text(encoding='utf-8-sig').splitlines())
    print('Сайт https://' + env['BOGDA_HOST'], 'Доска https://' + env['FAMILY_HOST'] + '/family', flush=True)
    for bot in BOTS:
        print(bot, 'задан' if env[bot + '_BOT_TOKEN'] else 'отключён', flush=True)

    def compose(*args, capture=False, output=None, source=None):
        proc = subprocess.run(['docker', 'compose', '--env-file', os.devnull, '-f', 'compose.yaml', *args],
                              cwd=ROOT, env={**os.environ, **env}, check=True, text=capture,
                              stdout=subprocess.PIPE if capture else output, stdin=source)
        return proc.stdout

    compose('config', '--quiet')
    if args.command == 'up':
        compose('up', '-d', '--build', '--wait', '--wait-timeout', '150')
    elif args.command in ('owner','admin'):
        compose('exec', '-T', 'family', 'node', 'app.mjs', 'create' if args.command=='owner' else 'admin')
    elif args.command == 'status':
        compose('ps')
    elif args.command == 'backup':
        backup(compose, args.directory)
    elif args.command == 'restore':
        require(args.snapshot and args.snapshot.is_file(), 'Укажите --snapshot и путь к копии')
        integrity(args.snapshot)
        compose('build', 'family')
        with args.snapshot.open('rb') as src:
            compose('run', '--rm', '--no-deps', '-T', 'family', 'node', 'restore.cjs', source=src)
    elif args.command == 'stop':
        compose('stop')


if __name__ == '__main__':
    os.umask(0o077)
    try:
        main()
    except (ValueError, OSError, sqlite3.Error, subprocess.CalledProcessError) as e:
        sys.exit(str(e))
