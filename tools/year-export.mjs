// Generate four optional, all-day calendar overlays, with no reminders.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {runInNewContext} from 'node:vm'
const year=Number(process.argv[2]),folder=process.argv[3]
if(!Number.isInteger(year)||year<2000||year>9998||!folder)throw Error('node tools/year-export.mjs 2027 output-directory')
const catalog=runInNewContext(readFileSync(new URL('../src/year.js',import.meta.url),'utf8')+'\nyearCatalog')
if(catalog.length!==240)throw Error('Expected 240 ideas')
mkdirSync(folder,{recursive:true})
function fold(line){
 let s='',result=''
 for(const c of line){
  if(Buffer.byteLength(s+c)>75){result+=s+'\r\n';s=' '}
  s+=c
 }
 return result+s
}
const esc=s=>s.replace(/[\\;,]/g,c=>'\\'+c).replace(/\n/g,'\\n')
const date=t=>new Date(t).toISOString().slice(0,10).replaceAll('-','')
const stamp=new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z'
for(let q=0;q<4;q++){
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//BOGDA//Family Calendar 31//RU','CALSCALE:GREGORIAN']
 for(let i=q*60;i<(q+1)*60;i++){
  const x=catalog[(i%24)*10+Math.floor(i/24)]
  const month=Math.floor(i/20)
  const start=Date.UTC(year,month,1),end=Date.UTC(year,month+1,1)
  const when=start+Math.floor((i%20+.5)*(end-start)/20/86400000)*86400000
  lines.push('BEGIN:VEVENT','UID:bogda-'+year+'-'+x.index+'@calendar.bogda.local','DTSTAMP:'+stamp,
   'DTSTART;VALUE=DATE:'+date(when),'DTEND;VALUE=DATE:'+date(when+86400000),'TRANSP:TRANSPARENT',
   'SUMMARY:'+esc(x.title),'DESCRIPTION:'+esc(x.topic+' · '+x.audience+' · '+x.minutes+' мин. Дату можно изменить.'),'END:VEVENT')
 }
 lines.push('END:VCALENDAR','')
 writeFileSync(join(folder,'BOGDA-'+year+'-Q'+(q+1)+'.ics'),lines.map(fold).join('\r\n'))
}
