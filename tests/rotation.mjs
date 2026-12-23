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
for(const sequence of [[60,10,60,10],[60,60,10,10]]){
 const day=days[0],limits=['A','B'].map(person=>({person,capacity:2,day,budget:70}))
 const cards=sequence.map((minutes,i)=>({minutes,day,id:String(i),kind:'task',who:'',rev:1}))
 const plan=propose(cards,limits,days)
 assert.deepEqual(limits.map(p=>plan.rows.filter(r=>r.who===p.person).reduce((n,r)=>n+r.cost,0)),[70,70])
 cards[0].travel=25
 const shifted=propose(cards,[limits[0]],days)
 assert.ok(shifted.rows.every(r=>r.id!=='0'&&r.who==='A'))
 assert.equal(shifted.rows.reduce((n,r)=>n+r.cost,0),70)
 cards[0].status='waiting';cards[0].recipient='A'
 assert.equal(propose(cards,[limits[0]],days).rows.length,0)
}
console.log('PASS: 70/70, shift, travel, pending reservations')
const tomorrow=days[1],limit=[{person:'B',day:tomorrow,capacity:3}]
const timed=[{id:'1',atTime:'23:55',day:days[0],minutes:20,kind:'task',who:'B'},
 {id:'2',atTime:'00:30',day:tomorrow,minutes:10,travel:20,kind:'task'},
 {id:'3',atTime:'00:30',day:tomorrow,minutes:10,travel:15,kind:'task'}]
assert.deepEqual(propose(timed,limit,days.slice(1)).rows.map(r=>r.id),['3'])
console.log('PASS: no cross-midnight collision with travel')
