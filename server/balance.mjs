// Only dated, unclaimed tasks enter a proposal. Limits are explicitly granted
// by each member for specific dates. Never infer availability from a blank day.
export function propose(cards,availability,days){
 const used=new Map(),week=new Map(),open=[]
 const occupied=new Map()
 const windowOf=c=>{
  if(!c.atTime||!c.day)return null
  const [h,m]=c.atTime.split(':').map(Number)
  const start=Date.parse(c.day)/60000+h*60+m
  return [start-(c.travel??0),start+(c.minutes??30)]
 }
 const conflict=(c,id)=>{
  const span=windowOf(c)
  return span&&occupied.get(id)?.some(([a,b])=>span[0]<b&&a<span[1])
 }
 const cost=c=>(c.minutes??30)+(c.travel??0)
 const load=(day,id)=>used.get(day+id)||{n:0,total:0}
 function reserve(c,id){
  const {n,total}=load(c.day,id)
  used.set(c.day+id,{n:n+1,total:total+cost(c)})
  week.set(id,(week.get(id)||0)+cost(c))
 }
 for(const c of cards){
  if(c.kind!=='task')continue
  const id=c.who||(c.status==='waiting'&&c.recipient)
  if(id&&c.atTime&&c.day&&!c.done){
   if(!occupied.has(id))occupied.set(id,[])
   occupied.get(id).push(windowOf(c))
  }
  if(!days.includes(c.day))continue
  if(id)reserve(c,id)
  else if(!c.done&&!c.status)open.push(c)
 }
 const rows=[]
 for(const c of open.sort((a,b)=>a.day.localeCompare(b.day)||cost(b)-cost(a)||a.id.localeCompare(b.id))){
  const candidates=availability.filter(a=>a.day===c.day).map(a=>({...a,...load(c.day,a.person),week:week.get(a.person)||0}))
   .filter(a=>!conflict(c,a.person)&&a.n<a.capacity&&a.total+cost(c)<=(a.budget??1440))
   .sort((a,b)=>a.week-b.week||a.total-b.total||a.n/a.capacity-b.n/b.capacity||a.person.localeCompare(b.person))
  if(!candidates.length)continue
  const {person,n,capacity}=candidates[0]
  rows.push({id:c.id,rev:c.rev,who:person,day:c.day,title:c.title,slot:n+1,capacity,cost:cost(c)})
  reserve(c,person)
  if(windowOf(c)){
   if(!occupied.has(person))occupied.set(person,[])
   occupied.get(person).push(windowOf(c))
  }
  if(rows.length===50)break
 }
 return {rows,remaining:open.length-rows.length}
}
