const prefix='family21-'+self.registration.scope+'-',cache=prefix+'37320107af8246d9a8'
const urls=['./','./index.html','./manifest.webmanifest','./icon-192.png','./icon-512.png'].map(u=>new URL(u,self.registration.scope).href)
self.addEventListener('install',e=>e.waitUntil(caches.open(cache).then(c=>c.addAll(urls.map(u=>new Request(u,{cache:'reload'}))))))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith(prefix)&&k!==cache)await caches.delete(k)
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 if(e.request.method==='GET'&&urls.includes(e.request.url))
 e.respondWith(caches.open(cache).then(async c=>await c.match(e.request)||fetch(e.request)))
})
