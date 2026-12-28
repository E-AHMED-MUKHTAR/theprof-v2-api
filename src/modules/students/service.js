const { period, active } = require('./subscription')
const { changeGrade, purchase } = require('./purchases')
const issue = require('../../shared/codes')
const { requireThat, ApiError } = require('../../shared/errors')
module.exports = function students(deps) {
  const { Teacher, Student, views, encrypt } = deps
  async function create(input, teacherID) {
    const waiting = !teacherID
    const assignedTeacher = teacherID ?? input.teacherCode
    requireThat(
      await Teacher.exists({ teacherID: assignedTeacher }),
      404,
      'المدرس المسجل غير موجود',
    )
    const student = await issue(
      Student,
      {
        assignedTeacher,
        deviceID: input.deviceID || '',
        studentName: input.studentName ?? input.studentname,
        studentNumber: encrypt(input.studentPhone ?? input.studentNumber),
        studentGrade: String(input.studentGrade ?? input.studentgrade),
        studentCash: input.studentcash ?? '0',
        ...(waiting
          ? { admissionStatus: 'Waiting', codeStatus: 'Expired' }
          : { admissionStatus: 'accepted', ...period() }),
      },
      'studentCode',
      5,
    )
    return {
      message: waiting ? 'تم ارسال الطلب للمدرس وفي حاله انتظار الموافقه' : 'تم إنشاء الطالب بنجاح',
      student: { ...views.student(student), deviceID: student.deviceID },
    }
  }
  async function login({ studentCode, deviceID }) {
    const row = await Student.findOne({ studentCode }).lean()
    requireThat(row, 404, 'طالب غير موجود')
    requireThat(!row.deviceID || row.deviceID === deviceID, 403, 'تم تسجيل الدخول بهاتف مختلف')
    if (row.admissionStatus === 'Waiting') return { message: 'في انتظار موافقه المدرس' }
    if (!active(row)) {
      await Student.updateOne(
        { _id: row._id, expireDate: row.expireDate ?? null },
        { $set: { codeStatus: 'Expired' } },
      )
      throw new ApiError(400, 'الرجاء تجديد الاشتراك')
    }
    const owner = await Teacher.findOne(
      { teacherID: row.assignedTeacher },
      'availableMonths availableClasses teacherSlider teacherNotifications',
    ).lean()
    requireThat(owner, 403, 'المدرس المسجل غير موجود')
    const bound = await Student.findOneAndUpdate(
      {
        _id: row._id,
        assignedTeacher: row.assignedTeacher,
        expireDate: row.expireDate,
        admissionStatus: row.admissionStatus ?? null,
        deviceID: { $in: ['', null, deviceID] },
      },
      { $set: { deviceID, codeStatus: 'Active' } },
      { returnDocument: 'after' },
    ).lean()
    requireThat(bound && active(bound), 403, 'تعذر تسجيل الدخول بهذا الهاتف')
    return { message: 'تم تسجيل الدخول بنجاح', data: views.catalog(bound, owner) }
  }
  async function list({ page, limit }, assignedTeacher) {
    const query = Student.find({ assignedTeacher, admissionStatus: 'Waiting' })
      .sort({ _id: 1 })
      .lean()
    if (page || limit) query.skip(((page || 1) - 1) * (limit || 50)).limit(limit || 50)
    return { message: 'نتائج البحث', requested: (await query).map(views.student) }
  }
  async function update(action, input, assignedTeacher) {
    const studentCode = input.studentCode ?? input.AcceptedCode
    const filter = { assignedTeacher, studentCode }
    const current = await Student.findOne(filter).lean()
    requireThat(current, 404, 'الطالب غير موجود')
    let changes, message
    if (action === 'edit') {
      requireThat(
        !input.expectedUpdatedAt || input.expectedUpdatedAt === current.updatedAt?.toISOString(),
        409,
        'تغيرت بيانات الطالب',
      )

      changes = {
        studentName: input.studentName,
        studentNumber: encrypt(input.studentNumber),
        studentCash: input.studentCash,
        studentGrade: String(input.studentGrade),
        ...changeGrade(current, input.studentGrade),
      }
      Object.assign(filter, {
        studentGrade: current.studentGrade,
        boughtMonths: current.boughtMonths ?? null,
        studentCash: current.studentCash,
        updatedAt: current.updatedAt ?? null,
      })
      message = 'تم تعديل الطالب بنجاح'
    } else {
      const accept = action === 'accept'
      requireThat(accept === (current.admissionStatus === 'Waiting'), 409, 'حالة الطلب غير صالحة')
      filter.admissionStatus = current.admissionStatus ?? null
      changes = { ...period(), admissionStatus: 'accepted' }
      message = accept ? 'تمت الموافقه' : 'تم تجديد المدة'
    }
    const row = await Student.findOneAndUpdate(
      filter,
      { $set: changes },
      { returnDocument: 'after', runValidators: true },
    ).lean()
    requireThat(row, 409, 'تغيرت بيانات الطالب')
    return { message, [action === 'accept' ? 'requested' : 'student']: views.student(row) }
  }
  return { create, login, list, update, buy: (input, session) => purchase(deps, input, session) }
}
