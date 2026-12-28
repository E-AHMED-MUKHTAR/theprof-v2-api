const { z } = require('zod')
const { cents, amount } = require('../modules/students/purchases')
const text = z.string().trim().min(1).max(2048)
const digits = z
  .union([z.string().regex(/^\d{1,15}$/), z.number().int().nonnegative()])
  .transform(String)
const int = digits.pipe(z.coerce.number().int().positive())
const money = z.union([z.number(), z.string()]).transform((v) => amount(cents(v)))
const password = z
  .string()
  .min(1)
  .refine((v) => Buffer.byteLength(v) <= 72)
const scalar = z.union([text, z.number(), z.boolean()]).transform(String)
const phone = z.string().trim().min(1).max(40)
const student = { studentCode: digits, deviceID: text }
const schemas = {
  add: {
    teacherNumber: phone,
    teacherName: text,
    teacherPass: password.refine((s) => s.trim().length >= 8),
  },
  login: { teacherID: digits, teacherPass: password },
  register: {
    studentName: text,
    studentPhone: phone,
    teacherCode: digits,
    studentGrade: int,
    deviceID: text.optional(),
  },
  create: { studentname: text, studentNumber: phone, studentgrade: int, studentcash: money },
  edit: {
    studentName: text,
    studentNumber: phone,
    studentGrade: int,
    studentCash: money,
    studentCode: digits,
    expectedUpdatedAt: z.iso.datetime().optional(),
  },
  renew: { studentCode: digits },
  accept: { AcceptedCode: digits },
  student,
  buy: { ...student, studentGrade: int, id: int },
  Month: { grade: int, name: text, di: scalar, vi: scalar, money: money },
  Lecture: { grade: int, monthId: int, exams: scalar, pdf: scalar, url: text },
  Notification: {
    grade: int,
    msg: text,
    img: z.string().max(2048).optional(),
    ti: scalar,
    vi: z.union([scalar, z.literal('')]).optional(),
  },
  Slider: { id: int, grade: int, monthId: int, img: text, ti: scalar, url: text },
  remove: { grade: int, id: int },
  child: { monthId: int, id: int, grade: int.optional() },
  list: {
    page: int.pipe(z.number().max(1000000)).optional(),
    limit: int.pipe(z.number().max(100)).optional(),
  },
}
module.exports = Object.fromEntries(
  Object.entries(schemas).map(([name, fields]) => [name, z.object(fields)]),
)
