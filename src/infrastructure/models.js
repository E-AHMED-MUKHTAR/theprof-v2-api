const { Schema } = require('mongoose')
const text = { type: String, required: true }
const positive = { type: Number, min: 1, required: true, validate: Number.isSafeInteger }
const options = { timestamps: true, autoIndex: false, autoCreate: false }
const child = (fields) => new Schema({ id: positive, grade: positive, ...fields }, { _id: false })
const teacher = new Schema(
  {
    teacherID: { ...text, unique: true },
    teacherName: text,
    teacherNumber: text,
    teacherPass: { ...text, select: false },
    isTeacher: { type: Boolean, default: true },
    isCenter: { type: Boolean, default: false },
    currentUpdate: { type: Object, default: {} },
    teacherChecksum: { type: String, select: false },
    availableMonths: [
      child({
        di: text,
        name: text,
        img: text,
        vi: text,
        money: { type: Number, min: 0, required: true },
      }),
    ],
    availableClasses: [
      child({
        description: text,
        title: text,
        img: text,
        url: text,
        videoId: text,
        monthId: positive,
        exams: text,
        pdf: text,
      }),
    ],
    teacherSlider: [child({ monthId: positive, img: text, url: text, ti: text })],
    teacherNotifications: [child({ date: text, msg: text, img: String, ti: text, vi: String })],
    counters: { type: Map, of: Number },
    salesRevision: Number,
  },
  options,
)
const student = new Schema(
  {
    studentCode: { ...text, unique: true },
    studentName: text,
    studentNumber: text,
    studentGrade: { ...text, match: /^[1-9]\d*$/ },
    studentCash: { ...text, match: /^\d{1,12}(?:\.\d{1,2})?$/ },
    assignedTeacher: text,
    deviceID: { type: String, default: '' },
    boughtMonths: { type: String, default: '' },
    previousGrades: { type: Map, of: [Number] },
    watchedClasses: { type: Array, default: [] },
    activateDate: { type: String, default: '' },
    expireDate: { type: String, default: '' },
    codeStatus: { ...text, enum: ['Active', 'Expired'] },
    admissionStatus: { ...text, enum: ['Waiting', 'accepted'] },
    isCenter: { type: String, enum: ['true', 'false'], default: 'false' },
  },
  options,
)
student.index({ assignedTeacher: 1, admissionStatus: 1, _id: 1 })
function models(db) {
  return { Teacher: db.model('profteacher', teacher), Student: db.model('profstudent', student) }
}
module.exports = models
