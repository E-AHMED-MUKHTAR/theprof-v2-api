const cors = require('cors')
const { createHmac } = require('node:crypto')
const { requireThat } = require('./errors')
function origins(allowed) {
  return [
    (req, res, next) => {
      res.set('Cache-Control', 'no-store')
      const origin = req.get('origin')
      requireThat(
        origin
          ? allowed.includes(origin)
          : !['cross-site', 'same-site'].includes(req.get('sec-fetch-site')),
        403,
        'مصدر غير مصرح به',
      )
      next()
    },
    cors({ origin: allowed, credentials: true }),
  ]
}
function limit(db, secret, scope, max, seconds) {
  return async (req, res, next) => {
    const window = Math.floor(Date.now() / 1000 / seconds)
    const hash = createHmac('sha256', secret)
      .update(req.ip || 'unknown')
      .digest('hex')
    const _id = [scope, window, hash].join(':')
    const expires = new Date((window + 1) * seconds * 1000)
    const row = await db
      .collection('request_limits')
      .findOneAndUpdate(
        { _id },
        { $inc: { hits: 1 }, $setOnInsert: { expires } },
        { upsert: true, returnDocument: 'after', includeResultMetadata: false },
      )
    requireThat(row.hits <= max, 429, 'محاولات كثيرة، حاول لاحقاً')
    next()
  }
}
function endpoint(schema, operation, status = 200) {
  return async (req, res) => {
    const input = schema.parse(req.method === 'GET' ? req.query : req.body)
    const result = await operation(input, req)
    res.status(status).json(result)
  }
}
module.exports = { origins, limit, endpoint }
