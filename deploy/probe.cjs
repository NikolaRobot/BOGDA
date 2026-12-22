// Node's fetch may replace Host, but this server checks its exact public value.
const req = require('node:http').get({
  hostname: '127.0.0.1', port: 8787, path: '/healthz',
  headers: { Host: new URL(process.env.BOGDA_ORIGIN).host },
  timeout: 3000
}, res => {
  res.resume()
  process.exitCode = res.statusCode === 200 ? 0 : 1
})
req.on('timeout', () => req.destroy())
req.on('error', () => { process.exitCode = 1 })
