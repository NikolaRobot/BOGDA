// An exclusive hard link prevents replacing an existing database, even on a race.
const fs = require('node:fs')
const {pipeline} = require('node:stream/promises')
const {DatabaseSync} = require('node:sqlite')
const dir = process.env.BOGDA_DATA
async function restore() {
  if (fs.readdirSync(dir).length) throw Error('Восстановление разрешено только в пустой том')
  const temp = fs.mkdtempSync(dir + '/restore-')
  try {
    const path = temp + '/snapshot.sqlite'
    await pipeline(process.stdin, fs.createWriteStream(path, {mode: 0o600, flags: 'wx'}))
    const db = new DatabaseSync(path)
    try {
      db.exec('PRAGMA journal_mode=DELETE')
      if (db.prepare('PRAGMA quick_check').get().quick_check !== 'ok') throw Error('Ошибка проверки SQLite')
      db.exec('DELETE FROM sessions; DELETE FROM codes;')
      // A restored snapshot must never resurrect a disconnected account.
      for (const table of ['botcodes', 'botlinks', 'recovery', 'chat_access']) {
        if (db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table)) {
          db.exec('DELETE FROM ' + table)
        }
      }
    } finally {
      db.close()
    }
    fs.linkSync(path, dir + '/family.sqlite')
    console.log('База восстановлена. Войдите заново.')
  } finally {
    fs.rmSync(temp, {recursive: true, force: true})
  }
}
restore().catch(e => { console.error(e.message); process.exitCode = 1 })
