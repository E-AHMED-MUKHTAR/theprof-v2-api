const express = require('express')
const helmet = require('helmet')
const models = require('./infrastructure/models')
const cipher = require('./infrastructure/cipher')
const { youtube } = require('./infrastructure/youtube')
const createViews = require('./shared/views')
const { origins, limit, endpoint } = require('./shared/http')
const { handleError, ApiError } = require('./shared/errors')
const input = require('./shared/inputs')
const auth = require('./modules/authentication/session')
const teachers = require('./modules/teachers/service')
const students = require('./modules/students/service')
const { service, collections } = require('./modules/content/service')

function createApp(db, config, metadata = youtube(config.YT_API_KEY)) {
  const crypto = cipher(config)
  const deps = { ...models(db), views: createViews(crypto), ...crypto, metadata }
  const staff = teachers(deps),
    learners = students(deps),
    content = service(deps)
  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', config.TRUST_PROXY_HOPS)
  const throttle = (scope, max, seconds) => limit(db, config.SESSION_SECRET, scope, max, seconds)
  app.use(
    helmet(),
    ...origins(config.ALLOWED_ORIGINS),
    throttle('all', 300, 60),
    express.json({ limit: '64kb' }),
    express.urlencoded({ extended: false, limit: '64kb', parameterLimit: 50 }),
    auth.sessions(db, config),
  )
  const admin = express.Router(),
    student = express.Router(),
    teacher = express.Router()
  admin.post(
    '/Create/New/Teacher',
    throttle('admin', 15, 900),
    auth.admin(config.ADMIN_API_KEY),
    endpoint(input.add, staff.add, 201),
  )
  admin.post('/signOut/exist/session/admin', auth.logout)
  student.post(
    '/Request/New/Acceptance',
    throttle('registration', 20, 900),
    endpoint(input.register, (data) => learners.create(data), 201),
  )
  student.post(
    '/GetTeacherDataByCode',
    throttle('device', 30, 900),
    endpoint(input.student, async (data, req) => {
      const result = await learners.login(data)
      if (result.data) await auth.authenticate(req, { role: 'student', ...data })
      return result
    }),
  )
  student.post(
    '/BuyMonth',
    endpoint(input.buy, (data, req) => learners.buy(data, req.session)),
  )
  student.post('/signOut/exist/session/student', auth.logout)
  teacher.post(
    '/login',
    throttle('login', 20, 900),
    endpoint(input.login, async (data, req) => {
      const result = await staff.login(data)
      await auth.authenticate(req, { role: 'teacher', teacherID: data.teacherID })
      return result
    }),
  )
  teacher.post('/logout/exist/session/teacher', auth.logout)
  teacher.use(auth.teacher(deps.Teacher))
  const owned = (schema, fn, status) =>
    endpoint(schema, (data, req) => fn(data, req.session.teacherID), status)
  teacher.post('/Create/NewStudent', owned(input.create, learners.create, 201))
  teacher.put('/Update/Student', owned(input.edit, learners.update.bind(null, 'edit')))
  teacher.put(
    '/Update/StudentActivationDate',
    owned(input.renew, learners.update.bind(null, 'renew')),
  )
  teacher.get('/see/requested/from/student', owned(input.list, learners.list))
  teacher.post(
    '/accept/requested/from/student',
    owned(input.accept, learners.update.bind(null, 'accept')),
  )
  for (const type of Object.keys(collections)) {
    teacher.post('/Create/' + type, owned(input[type], content.create.bind(null, type), 201))
    const schema = ['Slider', 'Lecture'].includes(type) ? input.child : input.remove
    teacher.delete('/Delete/' + type, owned(schema, content.remove.bind(null, type)))
  }
  app.use('/theprof/admin', admin)
  app.use('/theprof/students', student)
  app.use('/theprof/teachers', teacher)
  app.use(() => {
    throw new ApiError(404, 'المسار غير موجود')
  })
  app.use(handleError)
  return app
}
module.exports = createApp
