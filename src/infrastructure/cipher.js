const crypto = require('node:crypto')
module.exports = function cipher(config) {
  const legacy = Buffer.from(config.SECRET_KEY)
  const key = crypto.hkdfSync('sha256', legacy, Buffer.alloc(0), 'theprof/fields/v2', 32)
  function encrypt(value) {
    const iv = crypto.randomBytes(12)
    const stream = crypto.createCipheriv('aes-256-gcm', key, iv)
    const bytes = Buffer.concat([stream.update(value, 'utf8'), stream.final()])
    return [
      'v2',
      iv.toString('hex'),
      stream.getAuthTag().toString('hex'),
      bytes.toString('hex'),
    ].join(':')
  }
  function decrypt(value) {
    if (!value.startsWith('v2:')) {
      const stream = crypto.createDecipheriv(
        'aes-256-cbc',
        legacy,
        Buffer.from(config.initialization_vector_key),
      )
      return stream.update(value, 'hex', 'utf8') + stream.final('utf8')
    }
    const [, iv, tag, data] = value.split(':')
    if (tag.length !== 32) throw Error('Invalid record')
    const stream = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'hex'), {
      authTagLength: 16,
    })
    stream.setAuthTag(Buffer.from(tag, 'hex'))
    return stream.update(data, 'hex', 'utf8') + stream.final('utf8')
  }
  return { encrypt, decrypt }
}
