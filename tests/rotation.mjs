import assert from 'node:assert/strict'
import {propose} from '../server/rotation.mjs'
const days=Array.from({length:7},(_,i)=>'2026-12-'+(22+i))
const people=['a','b','c','d']
let seed=123456
function rnd(n){seed=(seed*1664525+1013904223)>>>0;return seed%n}
for(let i=0;i<500;i++){
 const limits=people.flatMap(person=>days.map(day=>({person,day,capacity:rnd(6)})))
 const cards=Array.from({length:1+rnd(80)},(_,k)=>({id:String(k),kind:rnd(7)?'task':'buy',who:rnd(3)?'':people[rnd(4)],done:!rnd(10),rev:1,day:days[rnd(7)]}))
 const {rows,remaining}=propose(cards,limits,days)
 assert.equal(rows.length+remaining,cards.filter(c=>!c.who&&!c.done&&c.kind==='task').length)
 assert.equal(new Set(rows.map(x=>x.id)).size,rows.length)
 assert.ok(rows.length<=50)
 for(const {person,day,capacity} of limits){
  const old=cards.filter(c=>c.kind==='task'&&c.who===person&&c.day===day).length
  assert.ok(rows.filter(x=>x.who===person&&x.day===day).length<=Math.max(capacity-old,0))
 }
 assert.deepEqual(rows,propose(cards.slice().reverse(),limits.slice().reverse(),days).rows)
}
console.log('PASS: 500 repeatable capacity and ordering checks')
