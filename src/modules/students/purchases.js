const { requireThat } = require('../../shared/errors')
const { active } = require('./subscription')
function cents(value) {
  requireThat(['string', 'number'].includes(typeof value), 400, 'قيمة مالية غير صالحة')
  const raw = String(value)
  requireThat(/^\d{1,12}(?:\.\d{1,2})?$/.test(raw), 400, 'قيمة مالية غير صالحة')
  const [whole, part = ''] = raw.split('.')
  return Number(whole) * 100 + Number(part.padEnd(2, '0'))
}
function amount(value) {
  return String(value / 100)
}
function holdings(student, grade) {
  if (Number(student.studentGrade) !== Number(grade))
    return new Set(student.previousGrades?.[grade] || [])
  return new Set((student.boughtMonths?.match(/\d+/g) || []).map(Number))
}
function encode(ids) {
  return Array.from(ids, (id) => '.' + id + '.').join('')
}
function changeGrade(student, grade) {
  if (Number(student.studentGrade) === grade) return {}
  return {
    ['previousGrades.' + student.studentGrade]: [...holdings(student, student.studentGrade)],
    boughtMonths: encode(holdings(student, grade)),
  }
}
async function purchase({ Student, Teacher }, input, identity) {
  const { studentCode, deviceID, studentGrade, id } = input
  requireThat(
    identity.role === 'student' &&
      identity.studentCode === studentCode &&
      identity.deviceID === deviceID,
    403,
    'برجاء تسجيل دخول مرة أخرى',
  )
  return Student.db.transaction(
    async (session) => {
      const student = await Student.findOne(
        { studentCode },
        'assignedTeacher studentCash studentGrade deviceID admissionStatus expireDate boughtMonths',
      )
        .session(session)
        .lean()
      requireThat(student, 404, 'لا يوجد طالب بهذا الكود')
      requireThat(student.deviceID === deviceID, 403, 'تم تسجيل الدخول بهاتف مختلف')
      requireThat(active(student), 403, 'الرجاء تجديد الاشتراك')
      requireThat(Number(student.studentGrade) === studentGrade, 409, 'خطأ في مستواك')
      const ids = holdings(student, studentGrade)
      requireThat(!ids.has(id), 409, 'انت بالفعل مشتري هذا الشهر')
      const match = { id, grade: studentGrade }
      const teacher = await Teacher.findOne(
        { teacherID: student.assignedTeacher },
        { availableMonths: { $elemMatch: match } },
      )
        .session(session)
        .lean()
      const month = teacher?.availableMonths?.[0]
      requireThat(month, 404, 'هذا الشهر غير متاح لهذا المستوى')
      const balance = cents(student.studentCash) - cents(month.money)
      requireThat(balance >= 0, 403, 'لا يوجد رصيد كافي برجاء شحن رصيد بأخبار المدرس الخاص بك')
      ids.add(id)
      const update = { studentCash: amount(balance), boughtMonths: encode(ids) }
      // A write conflict on either document restarts the complete decision.
      const lock = await Teacher.updateOne(
        { _id: teacher._id, availableMonths: { $elemMatch: match } },
        { $inc: { salesRevision: 1 } },
        { session, timestamps: false },
      )
      requireThat(lock.matchedCount, 409, 'تغيرت بيانات الشهر')
      await Student.updateOne({ _id: student._id }, { $set: update }, { session })
      return { message: 'تم شراء الشهر بنجاح', ...update }
    },
    { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } },
  )
}
module.exports = { purchase, cents, amount, holdings, encode, changeGrade }
