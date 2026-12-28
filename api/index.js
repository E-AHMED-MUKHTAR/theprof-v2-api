const start = require('../src/runtime')
let pending
module.exports = async function handler(req, res) {
  try {
    pending ??= start().catch((error) => {
      pending = undefined
      throw error
    })
    const { app } = await pending
    return app(req, res)
  } catch {
    res.statusCode = 503
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ title: 'Service Unavailable', message: 'الخدمة غير متاحة' }))
  }
}
