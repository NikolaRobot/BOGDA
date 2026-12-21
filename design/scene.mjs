// Original scalable artwork for wide and compact cards. No network assets.
import {writeFileSync} from 'node:fs'
let seed=24
function rnd(){seed=seed*16807%2147483647;return seed/2147483647}
let city='',reflections='',palms=''
for(let z=0;z<2;z++){
 for(let x=0;x<1200;){
 const w=18+Math.floor(rnd()*56),h=12+Math.round((x>695&&x<869?38:130)*rnd())+ (z?0:14),y=306-h
 city+='<g transform="translate('+x+' '+y+')"><path fill="'+(z?'#241d4c':'#844078')+'" d="M0 0h'+w+'v'+h+'H0z"/>'
 if(h>74)city+='<path fill="#442053" d="M6 0v-8h9v-13h2v13h5v8"/><circle cx="16" cy="-21" r="1.5" fill="#fff1b9"/>'
 for(let i=4;i<w-4;i+=8)for(let j=6;j<h;j+=9)if(rnd()<.35)city+='<path fill="'+(rnd()<.45?'#ffb973':'#fc6eaf')+'" d="M'+i+' '+j+'h4v2h-4z"/>'
 if(z&&h>85)city+='<path stroke="'+(rnd()<.5?'#79effc':'#ff63c0')+'" stroke-width="3" d="M1 0h'+(w-2)+'v'+(h-6)+'"/>'
 city+='</g>';x+=w+2
 }}
for(let i=0;i<220;i++){
 let y=Math.floor(rnd()*94),x=Math.floor(rnd()*1200),w=5+Math.floor(rnd()*65)
 reflections+='<path stroke="'+(Math.abs(x-750)<y+45?'#ffcf7f':rnd()<.6?'#ff72b5':'#9876ff')+'" stroke-width="'+(1+i%4)+'" opacity=".'+(2+i%7)+'" d="M'+x+' '+(306+y)+'h'+w+'"/>'
}
function palm(x,y,s,r){
 let p='<g fill="#141438" transform="translate('+x+' '+y+') rotate('+r+') scale('+s+')"><path d="M-10 410Q24 185 -3 0L4 -3Q42 179 24 410Z"/>'
 for(let i=0;i<11;i++){
 let side=i%2?-1:1
 p+='<g transform="scale('+side+' 1) rotate('+(-57+Math.floor(i/2)*24+rnd()*9)+') scale('+(.65+rnd()*.5).toFixed(2)+')"><path d="M0 0 Q70 -73 151 25 Q73 -50 0 5"/>'
 for(let k=1;k<=22;k++){let t=k/23,b=~~(t*144),c=~~(-122*t*(1-t)+24*t*t),l=~~(36*Math.sin(t*3.14)+rnd()*9)
 p+='<path d="M'+b+' '+c+'q17 4 21 '+l+'q-11 -17 -28 -'+(l-3)+'Z"/>'}
 p+='</g>'
 }
 return p+'</g>'
}
palms=palm(1100,62,1.2,10)+palm(973,149,.71,-6)+palm(494,195,.5,8)+palm(407,107,.96,-14)
writeFileSync('design/bay.svg',`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 400" preserveAspectRatio="xMaxYMid slice"><defs>
<linearGradient id="a" x2="0" y2="1"><stop stop-color="#4935a1"/><stop offset=".37" stop-color="#e24e9b"/><stop offset=".72" stop-color="#ff9960"/><stop offset="1" stop-color="#ffdf7c"/></linearGradient>
<linearGradient id="w" x2="0" y2="1"><stop stop-color="#fb7281"/><stop offset=".4" stop-color="#a042a3"/><stop offset="1" stop-color="#382c75"/></linearGradient>
<radialGradient id="g"><stop stop-color="#ffbc45"/><stop offset="1" stop-color="#ff9954" stop-opacity="0"/></radialGradient>
</defs><path fill="url(#a)" d="M0 0H1200V400H0z"/><circle cx="778" cy="193" r="230" fill="url(#g)"/><circle cx="778" cy="193" r="96" fill="#fff3ad"/>
<path fill="#ff9f9e" opacity=".66" d="M380 100l210-23-120 23 260-6-190 12zM800 135l260-26-70 16 190 3-165 10zM690 173l-240 2 80-16 215 8z"/>
<path stroke="#ff926e" stroke-width="6" d="M660 206h222m-220 14h222m-217 16h222m-220 13h220"/>
${city}<path fill="url(#w)" d="M0 306H1200V400H0z"/>${reflections}
<path fill="#171434" d="M0 395L430 350 560 369 641 400H0M1200 319l-180 14-148 67h328z"/>
<path fill="none" stroke="#44204d" stroke-width="4" d="M605 87q15-3 20 8 5-10 19-12m-7-21q8 0 13 7 4-7 14-9m-70 52q9-1 14 7 4-7 14-10"/>
${palms}</svg>`)
