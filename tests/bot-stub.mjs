// Preloaded only by tests/network.py. Provider traffic never leaves this process.
const local=globalThis.fetch
globalThis.fetch=async (url,init)=>{
 const dest=new URL(url)
 if(dest.hostname==='127.0.0.1')return local(url,init)
 if(!['api.telegram.org','platform-api2.max.ru'].includes(dest.hostname))throw Error('Unexpected outbound request')
 return Response.json({ok:true,message:{}})
}
