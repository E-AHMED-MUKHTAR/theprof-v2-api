const { videoId } = require('../../infrastructure/youtube')
const { format } = require('../students/subscription')
const { requireThat } = require('../../shared/errors')
const collections = {
  Month: 'availableMonths',
  Lecture: 'availableClasses',
  Slider: 'teacherSlider',
  Notification: 'teacherNotifications',
}
function counter(type, grade) {
  return type === 'Notification' ? type : type + '_' + grade
}
function highWater(row, type, grade) {
  const previous = row.counters?.[counter(type, grade)] || 0
  return row[collections[type]].reduce(
    (max, item) => (type === 'Notification' || item.grade === grade ? Math.max(max, item.id) : max),
    previous,
  )
}
function service({ Teacher, encrypt, views, metadata }) {
  async function mutate(teacherID, key, operation) {
    return Teacher.db.transaction(async (session) => {
      const row = await Teacher.findOne(
        { teacherID },
        [...new Set(['availableMonths', key, 'counters'])].join(' '),
      )
        .session(session)
        .lean()
      requireThat(row, 404, 'المعلم غير موجود')
      const { update, fields, message } = operation(row)
      const saved = await Teacher.findOneAndUpdate({ _id: row._id }, update, {
        session,
        runValidators: true,
        returnDocument: 'after',
        projection: fields.join(' '),
      }).lean()
      const result = { message }
      for (const key of fields)
        result[key] = key === 'availableClasses' ? saved[key].map(views.lecture) : saved[key]
      return result
    })
  }
  async function create(type, input, teacherID) {
    const key = collections[type]
    const item = { ...input }
    if (type === 'Lecture') {
      item.videoId = videoId(input.url)
      const details = await metadata(item.videoId)
      for (const [name, value] of Object.entries({ ...details, url: item.url }))
        item[name] = encrypt(value)
    }
    if (type === 'Notification') item.date = format()
    return mutate(teacherID, key, (row) => {
      const { grade, monthId } = item
      if (monthId)
        requireThat(
          row.availableMonths.some((m) => m.grade === grade && m.id === monthId),
          404,
          'هذا الشهر غير متاح لهذا المستوى',
        )
      const update = { $push: { [key]: item } }
      if (type === 'Slider') {
        requireThat(
          !row[key].some((s) => s.grade === grade && s.monthId === monthId && s.id === item.id),
          409,
          'العنصر موجود بالفعل',
        )
      } else {
        item.id = highWater(row, type, grade) + 1
        update.$set = { ['counters.' + counter(type, grade)]: item.id }
      }
      if (type === 'Month')
        item.img =
          'https://raw.githubusercontent.com/the-prof-corporation/the-prof/refs/heads/main/Numbers/' +
          item.id +
          '.png'
      return {
        update,
        fields: [key],
        message: type === 'Notification' ? 'تمت إضافة الإشعار بنجاح' : 'تم الإضافة',
      }
    })
  }
  function remove(type, input, teacherID) {
    const key = collections[type]
    return mutate(teacherID, key, (row) => {
      const found = row[key].filter((item) =>
        Object.entries(input).every(([field, value]) => item[field] === value),
      )
      requireThat(found.length, 404, 'العنصر غير موجود')
      requireThat(found.length === 1, 409, 'حدد الصف الدراسي')
      const { grade, id } = found[0]
      const fields = [key],
        pull = { [key]: { ...input, grade } }
      const update = { $pull: pull }
      if (type !== 'Slider')
        update.$set = { ['counters.' + counter(type, grade)]: highWater(row, type, grade) }
      if (type === 'Month') {
        pull.availableClasses = { grade, monthId: id }
        pull.teacherSlider = { grade, monthId: id }
        fields.push('availableClasses')
      }
      return { update, fields, message: 'تم حذف العنصر' }
    })
  }
  return { create, remove }
}
module.exports = { service, collections, highWater, counter }
