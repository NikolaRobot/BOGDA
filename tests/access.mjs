import {PGlite} from '@electric-sql/pglite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const db=new PGlite()
const ids=[1,2,3,4,5].map(i=>'00000000-0000-4000-a000-00000000000'+i)
const [a,b,c,r,v]=ids
await db.exec(`create role authenticated; create role anon; create schema auth;create table auth.users(id uuid primary key);
insert into auth.users values ('${a}'),('${b}'),('${c}');
create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
grant usage on schema auth to authenticated;`)
await db.exec(readFileSync('backend/setup.sql','utf8'))
const as=async id=>db.exec(`set role authenticated; set test.uid='${id}'`)
const run=async sql=>(await db.query(sql)).rows.length
await as(a)
await db.exec(`insert into family20 values ('${a}','${b}','${r}',repeat('a',90))`)
await as(c)
assert.equal(await run('select * from family20'),0)
assert.equal(await run('delete from family20 returning *'),0)
await assert.rejects(db.exec(`insert into family20 values ('${b}',null,'${v}',repeat('b',90))`))
await as(b)
assert.equal(await run('select * from family20'),1)
await assert.rejects(db.exec(`update family20 set owner_id='${b}'`))
assert.equal(await run('delete from family20 returning *'),0)
assert.equal(await run(`update family20 set revision='${v}' where revision='${r}' returning *`),1)
await as(a)
assert.equal(await run(`update family20 set revision='${r}' where revision='${r}' returning *`),0)
assert.equal(await run('delete from family20 returning *'),1)
await db.exec('set role anon')
await assert.rejects(db.query('select * from family20'))
await db.close()
console.log('RLS + conflict checks OK')
