const bcrypt = require('bcrypt')
const { requireThat } = require('../../shared/errors')
const issue = require('../../shared/codes')
const { active } = require('../students/subscription')
module.exports = function teachers({ Teacher, Student, views, encrypt }) {
  async function add({ teacherPass, teacherName, teacherNumber }) {
    const row = await issue(
      Teacher,
      {
        teacherPass: await bcrypt.hash(teacherPass, 12),
        teacherName,
        teacherNumber: encrypt(teacherNumber),
      },
      'teacherID',
      4,
    )
    return { message: 'تمت اضافه المدرس بنجاح', data: views.teacher(row) }
  }
  async function login({ teacherID, teacherPass }) {
    const row = await Teacher.findOne({ teacherID }).select('+teacherPass').lean()
    requireThat(row?.teacherPass, 404, 'المعلم غير موجود')
    requireThat(await bcrypt.compare(teacherPass, row.teacherPass), 403, 'كلمة المرور غير صحيحة')
    const now = new Date()
    let activeStudents = 0,
      totalStudents = 0
    const records = Student.find({ assignedTeacher: teacherID }, 'expireDate admissionStatus -_id')
      .lean()
      .cursor()
    for await (const student of records) {
      totalStudents++
      if (active(student, now)) activeStudents++
    }
    return {
      message: 'تسجيل دخول ناجح',
      data: {
        teacher: views.teacher(row),
        totalStudents,
        activeStudents,
        expiredStudents: totalStudents - activeStudents,
        availableClassesCount: row.availableClasses.length,
        availableMonthsCount: row.availableMonths.length,
      },
    }
  }
  return { add, login }
}
