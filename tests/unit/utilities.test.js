const { test } = require('node:test')
const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const cipher = require('../../src/infrastructure/cipher')
const { videoId, youtube } = require('../../src/infrastructure/youtube')
const issue = require('../../src/shared/codes')
const settings = require('../../src/config/settings')
const { handleError } = require('../../src/shared/errors')
test('legacy CBC reads and randomized authenticated writes', () => {
  const config = {
    SECRET_KEY: crypto.randomBytes(16).toString('hex'),
    initialization_vector_key: crypto.randomBytes(8).toString('hex'),
  }
  const legacy = crypto.createCipheriv(
    'aes-256-cbc',
    Buffer.from(config.SECRET_KEY),
    Buffer.from(config.initialization_vector_key),
  )
  const value = 'اختبار'
  const old = legacy.update(value, 'utf8', 'hex') + legacy.final('hex')
  const { encrypt, decrypt } = cipher(config)
  assert.equal(decrypt(old), value)
  const current = encrypt(value)
  assert.notEqual(current, encrypt(value))
  assert.equal(decrypt(current), value)
  assert.throws(() => decrypt(current + 'ff'))
  assert.throws(() => settings({}))
})
test('YouTube URLs and service failures', async () => {
  const id = 'abcdefghijk'
  for (const url of [
    'https://m.youtube.com/watch?t=2&v=',
    'https://youtube.com/shorts/',
    'youtu.be/',
    'youtube.com/embed/',
  ])
    assert.equal(videoId(url + id), id)
  for (const url of [
    'a',
    'https://fake.youtube.com/watch?v=' + id,
    'youtube.com/watch',
    'http://[',
  ])
    assert.throws(() => videoId(url))
  const lookup = (result) =>
    youtube('test', async () => ({ ok: true, json: async () => result }))(id)
  await assert.rejects(lookup({ items: [] }), { status: 404 })
  await assert.rejects(lookup({}), { status: 502 })
  await assert.rejects(lookup({ items: [{}] }), { status: 502 })
  await assert.rejects(youtube('test', async () => ({ ok: false }))(id), { status: 502 })
  await assert.rejects(
    youtube('test', async () => {
      throw new DOMException('', 'TimeoutError')
    })(id),
    { status: 504 },
  )
  assert.deepEqual(
    await lookup({
      items: [{ snippet: { title: 'Title', thumbnails: { default: { url: 'img' } } } }],
    }),
    { title: 'Title', description: '', img: 'img' },
  )
})
test('unique collision retry is bounded and unrelated failures propagate', async () => {
  let calls = 0
  const duplicate = { code: 11000, keyPattern: { studentCode: 1 } }
  const model = {
    create(data) {
      if (++calls === 1) throw duplicate
      return { toObject: () => data }
    },
  }
  assert.match((await issue(model, {}, 'studentCode', 5)).studentCode, /^\d{5}$/)
  await assert.rejects(
    issue(
      {
        create() {
          throw duplicate
        },
      },
      {},
      'studentCode',
      5,
    ),
    { status: 503 },
  )
  await assert.rejects(
    issue(
      {
        create() {
          throw Error('storage')
        },
      },
      {},
      'studentCode',
      5,
    ),
    /storage/,
  )
})
test('error responses omit diagnostic details', () => {
  for (const [err, status] of [
    [{ code: 11000 }, 409],
    [{ name: 'MongoNetworkError' }, 503],
    [{ status: 413 }, 413],
    [Error('internal-private'), 500],
  ]) {
    const res = {
      status(n) {
        assert.equal(n, status)
        return this
      },
      json(data) {
        assert.ok(!JSON.stringify(data).includes('internal-private'))
        assert.ok(!data.stack)
      },
    }
    handleError(err, {}, res)
  }
})
