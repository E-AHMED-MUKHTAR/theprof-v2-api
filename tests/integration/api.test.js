const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { randomBytes } = require('node:crypto')
const { MongoMemoryReplSet } = require('mongodb-memory-server-core')
const request = require('supertest')
const settings = require('../../src/config/settings')
const connect = require('../../src/infrastructure/database')
const models = require('../../src/infrastructure/models')
const createApp = require('../../src/app')
const { ApiError } = require('../../src/shared/errors')
const secret = () => randomBytes(16).toString('hex')
let db, replica, app, config, Student, Teacher
const teachers = '/theprof/teachers/',
  students = '/theprof/students/',
  admin = '/theprof/admin/'
const add = admin + 'Create/New/Teacher',
  login = teachers + 'login',
  signin = students + 'GetTeacherDataByCode',
  buy = students + 'BuyMonth'
const registration = students + 'Request/New/Acceptance'
const renew = teachers + 'Update/StudentActivationDate',
  accept = teachers + 'accept/requested/from/student'
const month = { grade: 1, money: '0.10', name: 'May', di: 'text', vi: 'video' }
const lecture = {
  grade: 1,
  monthId: 1,
  exams: 'exam',
  pdf: 'pdf',
  url: 'https://youtu.be/abcdefghijk',
}
const slider = {
  id: 1,
  grade: 1,
  monthId: 1,
  img: 'image',
  ti: 'slide',
  url: 'https://example.org',
}
const note = { msg: 'news', ti: 'title', grade: 1 }
const profile = {
  studentname: 'Learner',
  studentNumber: '0123',
  studentcash: '0.30',
  studentgrade: 1,
}
const edit = { studentName: 'New', studentNumber: '0123', studentCash: 0, studentGrade: 1 }
before(async () => {
  process.env.APP_TIMEZONE = 'UTC'
  replica = await MongoMemoryReplSet.create({ replSet: { count: 1, args: ['--nounixsocket'] } })
  config = settings({
    DATABASE_CONNECTION: replica.getUri('isolated'),
    NODE_ENV: 'test',
    SECRET_KEY: secret(),
    SESSION_SECRET: secret(),
    ADMIN_API_KEY: secret(),
    initialization_vector_key: secret().slice(0, 16),
    YT_API_KEY: secret(),
    ALLOWED_ORIGINS: 'https://example.org',
  })
  db = await connect(config.DATABASE_CONNECTION)
  ;({ Teacher, Student } = models(db))
  app = createApp(db, config, async (id) => {
    if (id === 'fffffffffff') throw new ApiError(502, 'تعذر جلب بيانات الفيديو')
    return { title: 'Title', description: '', img: 'image' }
  })
})
after(async () => {
  await db?.close()
  await replica?.stop()
})
async function owner() {
  const agent = request.agent(app)
  const teacherPass = secret()
  const created = await request(app)
    .post(add)
    .set('x-admin-key', config.ADMIN_API_KEY)
    .send({ teacherPass, teacherName: 'Test', teacherNumber: '0111' })
    .expect(201)
  const { teacherID } = created.body.data
  assert.match(teacherID, /^\d{4}$/)
  assert.ok(!created.body.data.teacherPass)
  const creds = { teacherID, teacherPass }
  const response = await agent.post(login).send(creds).expect(200)
  assert.ok(!response.body.data.teacher.teacherPass)
  assert.match(response.headers['set-cookie'][0], /HttpOnly/)
  return { agent, teacherID, creds }
}
async function enrol(agent, fields = {}) {
  const { body } = await agent
    .post(teachers + 'Create/NewStudent')
    .send({ ...profile, ...fields })
    .expect(201)
  assert.match(body.student.studentCode, /^\d{5}$/)
  return { studentCode: body.student.studentCode, deviceID: secret() }
}
const create = (agent, type, data, status = 201) =>
  agent
    .post(teachers + 'Create/' + type)
    .send(data)
    .expect(status)
const remove = (agent, type, data, status = 200) =>
  agent
    .delete(teachers + 'Delete/' + type)
    .send(data)
    .expect(status)
test('validation, origin policy, admin, login and logout replay', async () => {
  await request(app).post(add).send({}).expect(401)
  await request(app).post(add).set('x-admin-key', config.ADMIN_API_KEY).send({}).expect(400)
  await request(app).post(login).set('Origin', 'https://other.example').expect(403)
  await request(app)
    .post(login)
    .set('Origin', 'https://example.org')
    .send({ teacherID: '9999' })
    .expect(400)
  await request(app)
    .post(login)
    .send({ teacherID: { $ne: null }, teacherPass: 'x' })
    .expect(400)
  await request(app).post(login).send({ teacherID: '9999', teacherPass: 'x' }).expect(404)
  await request(app).post(login).type('json').send('{').expect(400)
  await request(app).get('/oops').expect(404)
  await request(app)
    .post(teachers + 'Create/Month')
    .expect(401)
  const { agent, creds } = await owner()
  await request(app)
    .post(login)
    .send({ ...creds, teacherPass: 'wrong' })
    .expect(403)
  const r = await agent.post(login).send(creds).expect(200)
  const previous = r.headers['set-cookie'][0].split(';')[0]
  assert.ok(
    !JSON.stringify(await db.collection('sessions_v2').find().toArray()).includes(
      creds.teacherPass,
    ),
  )
  await agent.post(login).send(creds).expect(200)
  await request(app)
    .get(teachers + 'see/requested/from/student')
    .set('Cookie', previous)
    .expect(401)
  await agent
    .post(teachers + 'logout/exist/session/teacher')
    .expect(200)
    .expect('set-cookie', /custom.sid=;/)
  await agent.get(teachers + 'see/requested/from/student').expect(401)
  await request(app)
    .post(admin + 'signOut/exist/session/admin')
    .expect(200)
})
test('waiting, approval, teacher ownership, expiration and renewal', async () => {
  const { agent, teacherID, creds } = await owner()
  const second = await owner()
  const payload = {
    studentName: 'Name',
    studentPhone: '1234',
    teacherCode: teacherID,
    studentGrade: '1',
    deviceID: 'test',
  }
  await request(app)
    .post(registration)
    .send({ ...payload, teacherCode: '123456' })
    .expect(404)
  const { body } = await request(app).post(registration).send(payload).expect(201)
  const { studentCode } = body.student,
    device = { studentCode, deviceID: 'test' }
  const client = request.agent(app)
  assert.ok(!(await client.post(signin).send(device).expect(200)).body.data)
  await client
    .post(buy)
    .send({ ...device, studentGrade: 1, id: 1 })
    .expect(403)
  const list = await agent.get(teachers + 'see/requested/from/student?page=1&limit=2').expect(200)
  assert.equal(list.body.requested[0].studentCode, studentCode)
  await second.agent.post(accept).send({ AcceptedCode: studentCode }).expect(404)
  await second.agent
    .put(teachers + 'Update/Student')
    .send({ ...edit, studentCode })
    .expect(404)
  await agent.put(renew).send({ studentCode }).expect(409)
  await agent.post(accept).send({ AcceptedCode: studentCode }).expect(200)
  await agent.post(accept).send({ AcceptedCode: studentCode }).expect(409)
  await client.post(signin).send(device).expect(200)
  await Student.updateOne({ studentCode }, { expireDate: '01/01/2020 - 12:00:00 AM' })
  await client
    .post(buy)
    .send({ ...device, studentGrade: 1, id: 1 })
    .expect(403)
  await client.post(signin).send(device).expect(400)
  assert.equal((await agent.post(login).send(creds)).body.data.expiredStudents, 1)
  await agent.put(renew).send({ studentCode }).expect(200)
  assert.equal((await agent.post(login).send(creds)).body.data.activeStudents, 1)
  await client.post(signin).send(device).expect(200)
  await client.post(students + 'signOut/exist/session/student').expect(200)
  await client
    .post(buy)
    .send({ ...device, id: 1, studentGrade: 1 })
    .expect(403)
})
test('device race, purchases, decimal balance, grade transition, insufficient funds', async () => {
  const { agent } = await owner()
  const device = await enrol(agent)
  const client = request.agent(app)
  const attempts = await Promise.all(
    [device, { ...device, deviceID: 'other' }].map((d) => request(app).post(signin).send(d)),
  )
  assert.deepEqual(attempts.map((r) => r.status).sort(), [200, 403])
  device.deviceID = (await Student.findOne({ studentCode: device.studentCode })).deviceID
  await client.post(signin).send(device).expect(200)
  await create(agent, 'Month', { ...month, money: -1 }, 400)
  await create(agent, 'Month', month)
  await create(agent, 'Month', { ...month, grade: 2 })
  await create(agent, 'Lecture', lecture)
  await create(agent, 'Lecture', { ...lecture, grade: 2 })
  const order = { ...device, id: 1, studentGrade: 1 }
  await client
    .post(buy)
    .send({ ...order, id: 10 })
    .expect(404)
  await client
    .post(buy)
    .send({ ...order, studentGrade: 2 })
    .expect(409)
  const results = await Promise.all(Array.from({ length: 8 }, () => client.post(buy).send(order)))
  assert.equal(results.filter((r) => r.status === 200).length, 1)
  assert.equal(results.filter((r) => r.status === 409).length, 7)
  const data = (await client.post(signin).send(device).expect(200)).body.data
  assert.equal(data.studentCash, '0.2')
  assert.equal(data.boughtMonths, '.1.')
  assert.equal(data.availableClasses.length, 1)
  assert.equal(data.availableClasses[0].title, 'Title')
  assert.equal(data.teacher.length, 1)
  await agent
    .put(teachers + 'Update/Student')
    .send({
      ...edit,
      studentCode: device.studentCode,
      expectedUpdatedAt: '2020-01-01T00:00:00.000Z',
    })
    .expect(409)
  const change = (studentGrade) =>
    agent
      .put(teachers + 'Update/Student')
      .send({ ...edit, studentGrade, studentCode: device.studentCode })
      .expect(200)
  await change(2)
  assert.deepEqual(
    (await client.post(signin).send(device).expect(200)).body.data.availableClasses,
    [],
  )
  await client
    .post(buy)
    .send({ ...order, studentGrade: 2 })
    .expect(403)
  await change(1)
  await client.post(buy).send(order).expect(409)
})
test('concurrent creation, cascade by monthId, ambiguous deletion and external failure', async () => {
  const { agent } = await owner()
  await create(agent, 'Lecture', lecture, 404)
  await Promise.all([create(agent, 'Month', month), create(agent, 'Month', month)])
  await create(agent, 'Month', { ...month, grade: '2' })
  await create(agent, 'Lecture', { ...lecture, url: 'https://youtu.be/fffffffffff' }, 502)
  await create(agent, 'Lecture', { ...lecture, monthId: 2 })
  await create(agent, 'Lecture', lecture)
  await create(agent, 'Lecture', { ...lecture, grade: 2 })
  await create(agent, 'Slider', slider)
  await create(agent, 'Slider', slider, 409)
  await create(agent, 'Slider', { ...slider, grade: 2 })
  await remove(agent, 'Slider', { id: 1, monthId: 1 }, 409)
  await remove(agent, 'Slider', { id: 1, monthId: 1, grade: 2 })
  await create(agent, 'Notification', note)
  await remove(agent, 'Notification', { grade: 1, id: 1 })
  const { body } = await remove(agent, 'Month', { id: 1, grade: 1 })
  assert.deepEqual(
    body.availableClasses.map((c) => [c.grade, c.monthId]),
    [
      [1, 2],
      [2, 1],
    ],
  )
  await remove(agent, 'Slider', { id: 1, monthId: 1 }, 404)
  await remove(agent, 'Lecture', { id: 1, monthId: 2 })
  await remove(agent, 'Month', { id: 2, grade: 1 })
  const next = await create(agent, 'Month', month)
  assert.equal(next.body.availableMonths.at(-1).id, 3)
})
test('legacy migration blocks invalid rows, preserves purchases, and is idempotent', async () => {
  const migrate = require('../../scripts/migrate')
  const { agent, teacherID } = await owner()
  const { studentCode } = await enrol(agent)
  await assert.rejects(Student.collection.insertOne({ studentCode }), { code: 11000 })
  const bad = await Student.collection.insertOne({ studentCode: 'invalid' })
  const dry = await migrate(db, config)
  assert.equal(dry.invalidStudents, 1)
  assert.equal((await migrate(db, config, true)).invalidStudents, 1)
  await Student.collection.deleteOne({ _id: bad.insertedId })
  await Student.updateOne({ studentCode }, { boughtMonths: '.9.' })
  const preview = await migrate(db, config)
  assert.equal(preview.invalidTeachers + preview.invalidStudents, 0)
  assert.equal(preview.retiredPurchases, 1)
  assert.equal((await Teacher.findOne({ teacherID }).lean()).counters, undefined)
  await migrate(db, config, true)
  await migrate(db, config, true)
  assert.equal((await create(agent, 'Month', month)).body.availableMonths[0].id, 10)
  assert.equal((await Student.findOne({ studentCode })).boughtMonths, '.9.')
})
test('two independent orders cannot spend the same balance', async () => {
  const { agent } = await owner()
  const device = await enrol(agent, { studentcash: '0.1' })
  const client = request.agent(app)
  await client.post(signin).send(device).expect(200)
  await create(agent, 'Month', month)
  await create(agent, 'Month', month)
  const replies = await Promise.all(
    [1, 2].map((id) => client.post(buy).send({ ...device, studentGrade: 1, id })),
  )
  assert.deepEqual(replies.map((r) => r.status).sort(), [200, 403])
  const row = await Student.findOne({ studentCode: device.studentCode })
  assert.equal(row.studentCash, '0')
  assert.match(row.boughtMonths, /^\.[12]\.$/)
})
test('server, migration CLI and serverless adapter on the disposable replica set', async () => {
  const { spawn, execFile } = require('node:child_process')
  const { promisify } = require('node:util')
  const { once } = require('node:events')
  const net = require('node:net')
  const socket = net.createServer().listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const port = socket.address().port
  await promisify(socket.close).call(socket)
  const env = {
    ...process.env,
    ...config,
    PORT: String(port),
    ALLOWED_ORIGINS: 'https://example.org',
  }
  for (const flag of ['--dry-run', '--apply']) {
    const { stdout } = await promisify(execFile)(process.execPath, ['scripts/migrate.js', flag], {
      env,
    })
    assert.equal(JSON.parse(stdout).apply, flag === '--apply')
  }
  const child = spawn(process.execPath, ['src/server.js'], {
    env,
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  const closed = once(child, 'exit')
  try {
    const ready = await Promise.race([once(child.stdout, 'data'), closed])
    assert.match(String(ready[0]), /Listening/)
    const response = await fetch('http://127.0.0.1:' + port + '/theprof/teachers/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    })
    assert.equal(response.status, 400)
  } finally {
    child.kill('SIGTERM')
    assert.equal((await closed)[0], 0)
  }
  await promisify(execFile)(
    process.execPath,
    [
      '-e',
      `
 const request=require('supertest')
 const api=require('./api/index')
 Promise.all([1,2].map(()=>request(api).get('/theprof/teachers/see/requested/from/student').expect(401))).then(()=>process.exit(0),()=>process.exit(1))
 `,
    ],
    { env },
  )
})
test('secure cookie through trusted TLS terminator, legacy direct student and grade-filtered feed', async () => {
  const { agent, creds } = await owner()
  const secure = createApp(db, { ...config, NODE_ENV: 'production', TRUST_PROXY_HOPS: 1 })
  await request(secure)
    .post(login)
    .set('X-Forwarded-Proto', 'https')
    .send(creds)
    .expect(200)
    .expect('set-cookie', /Secure; SameSite=Lax/)
  const student = await enrol(agent)
  await Student.collection.updateOne(
    { studentCode: student.studentCode },
    { $unset: { admissionStatus: 1 } },
  )
  await create(agent, 'Month', month)
  await create(agent, 'Slider', slider)
  await create(agent, 'Notification', note)
  await create(agent, 'Notification', { ...note, grade: 2 })
  const response = await request(app).post(signin).send(student).expect(200)
  assert.equal(response.body.data.notifications.length, 1)
  assert.equal(response.body.data.slider.length, 1)
  await request(app)
    .post(signin)
    .send({ ...student, deviceID: 'different' })
    .expect(403)
  await request(app)
    .post(signin)
    .send({ ...student, studentCode: '123456' })
    .expect(404)
})
test('rate limit is shared between app instances', async () => {
  const other = createApp(db, config)
  for (let i = 0; i < 15; i++)
    await request(i % 2 ? app : other)
      .post(add)
      .send({})
  await request(other).post(add).send({}).expect(429)
})
