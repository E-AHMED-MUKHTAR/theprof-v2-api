require('dotenv').config({ quiet: true })
const mongoose = require('mongoose')
const settings = require('../src/config/settings')
const models = require('../src/infrastructure/models')
const cipher = require('../src/infrastructure/cipher')
const { cents, holdings } = require('../src/modules/students/purchases')
const { collections, counter } = require('../src/modules/content/service')
const { DateTime } = require('luxon')
const validId = (n) => Number.isSafeInteger(n) && n > 0
function check(ok) {
  if (!ok) throw Error('Invalid legacy record')
}
async function migrate(db, config, apply = false) {
  const { Teacher, Student } = models(db)
  const { decrypt } = cipher(config)
  const teachers = new Map(),
    codes = new Set()
  const counts = {
    teachers: 0,
    students: 0,
    invalidTeachers: 0,
    invalidStudents: 0,
    retiredPurchases: 0,
    apply,
  }
  function reserve(state, type, grade, id) {
    check(validId(grade) && validId(id))
    const key = 'counters.' + counter(type, grade)
    state.max[key] = Math.max(state.max[key] || 0, id)
  }
  for await (const t of Teacher.collection.find({})) {
    counts.teachers++
    try {
      check(
        /^\d{4}$/.test(t.teacherID) &&
          !teachers.has(t.teacherID) &&
          t.teacherName &&
          /^\$2[ab]\$/.test(t.teacherPass),
      )
      check(decrypt(t.teacherNumber))
      const state = { _id: t._id, max: {}, months: new Set() }
      for (const [type, key] of Object.entries(collections)) {
        const seen = new Set()
        for (const item of t[key]) {
          const { id, grade, monthId } = item
          check(validId(id) && validId(grade))
          const token = [grade, id, type === 'Slider' ? monthId : ''].join(':')
          check(!seen.has(token))
          seen.add(token)
          if (type !== 'Slider') reserve(state, type, grade, id)
          if (type === 'Month') {
            cents(item.money)
            state.months.add(grade + ':' + id)
          }
          if (type === 'Lecture' || type === 'Slider')
            check(state.months.has(grade + ':' + monthId))
          if (type === 'Lecture')
            for (const name of ['title', 'img', 'url', 'description']) decrypt(item[name])
        }
      }
      teachers.set(t.teacherID, state)
    } catch {
      counts.invalidTeachers++
    }
  }
  for await (const s of Student.collection.find({})) {
    counts.students++
    try {
      const owner = teachers.get(s.assignedTeacher)
      check(owner && /^\d{5}$/.test(s.studentCode) && !codes.has(s.studentCode))
      codes.add(s.studentCode)
      check(s.studentName && decrypt(s.studentNumber) && /^[1-9]\d*$/.test(s.studentGrade))
      check(!s.admissionStatus || ['Waiting', 'accepted'].includes(s.admissionStatus))
      if (s.admissionStatus !== 'Waiting')
        check(
          DateTime.fromFormat(s.expireDate, 'dd/MM/yyyy - hh:mm:ss a', {
            zone: config.APP_TIMEZONE,
            locale: 'en-US',
          }).isValid,
        )
      cents(s.studentCash)
      check(typeof s.boughtMonths === 'string' && /^(?:\.\d+\.)*$/.test(s.boughtMonths))
      const grades = { ...s.previousGrades, [s.studentGrade]: [...holdings(s, s.studentGrade)] }
      for (const [grade, ids] of Object.entries(grades)) {
        for (const id of ids) {
          reserve(owner, 'Month', Number(grade), id)
          if (!owner.months.has(grade + ':' + id)) counts.retiredPurchases++
        }
      }
    } catch {
      counts.invalidStudents++
    }
  }
  if (apply && !counts.invalidTeachers && !counts.invalidStudents) {
    await Teacher.createIndexes()
    await Student.createIndexes()
    const batch = []
    for (const { _id, max } of teachers.values()) {
      if (Object.keys(max).length)
        batch.push({ updateOne: { filter: { _id }, update: { $max: max } } })
      if (batch.length >= 250) await Teacher.collection.bulkWrite(batch.splice(0))
    }
    if (batch.length) await Teacher.collection.bulkWrite(batch)
  }
  return counts
}
async function main() {
  const config = settings()
  const args = process.argv.slice(2)
  check(args.length === 0 || (args.length === 1 && ['--dry-run', '--apply'].includes(args[0])))
  const db = await mongoose
    .createConnection(config.DATABASE_CONNECTION, {
      autoIndex: false,
      autoCreate: false,
      serverSelectionTimeoutMS: 5000,
    })
    .asPromise()
  try {
    const result = await migrate(db, config, args.includes('--apply'))
    console.log(JSON.stringify(result))
    if (result.invalidTeachers || result.invalidStudents) process.exitCode = 1
  } finally {
    await db.close()
  }
}
if (require.main === module)
  main().catch(() => {
    console.error('Migration failed. Check settings, permissions and indexes.')
    process.exitCode = 1
  })
module.exports = migrate
