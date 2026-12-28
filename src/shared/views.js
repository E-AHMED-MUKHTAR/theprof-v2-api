const { holdings } = require('../modules/students/purchases')
function pick(row, keys) {
  return Object.fromEntries(
    keys
      .split(' ')
      .filter((k) => row[k] !== undefined)
      .map((k) => [k, row[k]]),
  )
}
module.exports = function views({ decrypt }) {
  function lecture(row) {
    const data = pick(row, 'id grade monthId videoId exams pdf')
    for (const field of ['title', 'description', 'img', 'url']) data[field] = decrypt(row[field])
    return data
  }
  function student(row) {
    return {
      ...pick(
        row,
        '_id studentCode studentName studentGrade studentCash boughtMonths assignedTeacher activateDate expireDate codeStatus isCenter watchedClasses admissionStatus createdAt updatedAt __v',
      ),
      studentNumber: decrypt(row.studentNumber),
    }
  }
  function teacher(row) {
    return {
      ...pick(
        row,
        '_id teacherID teacherName isTeacher isCenter teacherSlider teacherNotifications availableMonths currentUpdate createdAt updatedAt __v',
      ),
      teacherNumber: decrypt(row.teacherNumber),
      availableClasses: row.availableClasses.map(lecture),
    }
  }
  function catalog(row, owner) {
    const grade = Number(row.studentGrade)
    const matches = (item) => item.grade === grade
    const teacher = owner.availableMonths.filter(matches)
    const ids = new Set(teacher.map((m) => m.id))
    const paid = holdings(row, grade)
    return {
      ...student(row),
      deviceID: row.deviceID,
      teacher,
      slider: owner.teacherSlider.filter((s) => matches(s) && ids.has(s.monthId)),
      notifications: owner.teacherNotifications.filter(matches),
      availableClasses: owner.availableClasses
        .filter((c) => matches(c) && ids.has(c.monthId) && paid.has(c.monthId))
        .map(lecture),
    }
  }
  return { student, teacher, catalog, lecture }
}
