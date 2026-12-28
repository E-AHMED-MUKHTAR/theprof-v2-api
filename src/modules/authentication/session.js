const { promisify } = require('node:util')
const { timingSafeEqual, createHash } = require('node:crypto')
const session = require('express-session')
const { MongoStore } = require('connect-mongo')
const { requireThat } = require('../../shared/errors')
const cookieName = 'custom.sid'
function sessions(db, config) {
  const ttl = 3 * 60 * 60
  const store = MongoStore.create({
    client: db.getClient(),
    dbName: db.name,
    collectionName: 'sessions_v2',
    ttl,
    autoRemove: 'disabled',
  })
  store.on('error', () => console.error('Session store error'))
  return session({
    store,
    name: cookieName,
    secret: config.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      maxAge: ttl * 1000,
      httpOnly: true,
      secure: config.NODE_ENV === 'production',
      sameSite: 'lax',
    },
  })
}
async function authenticate(req, values) {
  await promisify(req.session.regenerate).call(req.session)
  Object.assign(req.session, values)
  await promisify(req.session.save).call(req.session)
}
async function logout(req, res) {
  await promisify(req.session.destroy).call(req.session)
  res.clearCookie(cookieName, { path: '/' })
  res.json({ message: 'تم تسجيل الخروج بنجاح' })
}
function admin(key) {
  const digest = (s) => createHash('sha256').update(s).digest()
  const expected = digest(key)
  return (req, res, next) => {
    requireThat(timingSafeEqual(expected, digest(req.get('x-admin-key') || '')), 401, 'غير مصرح لك')
    next()
  }
}
function teacher(Teacher) {
  return async (req, res, next) => {
    requireThat(
      req.session?.role === 'teacher' &&
        req.session.teacherID &&
        (await Teacher.exists({ teacherID: req.session.teacherID })),
      401,
      'غير مصرح لك. الرجاء تسجيل الدخول.',
    )
    next()
  }
}
module.exports = { sessions, authenticate, logout, admin, teacher }
