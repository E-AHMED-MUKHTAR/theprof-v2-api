const { STATUS_CODES } = require('node:http')
class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}
function requireThat(ok, status, message) {
  if (!ok) throw new ApiError(status, message)
}
function handleError(err, req, res, next) {
  if (res.headersSent) return next(err)
  let status = 500,
    message = 'خطأ داخلي في النظام'
  if (err instanceof ApiError) {
    status = err.status
    message = err.message
  } else if (
    err.name === 'ZodError' ||
    err.name === 'ValidationError' ||
    err.type === 'entity.parse.failed'
  ) {
    status = 400
    message = 'الرجاء إدخال بيانات صحيحة'
  } else if (err.code === 11000) {
    status = 409
    message = 'البيانات موجودة بالفعل'
  } else if ([400, 413, 415].includes(err.status)) {
    status = err.status
    message = 'طلب غير صالح'
  } else if (err.name?.startsWith('Mongo')) {
    status = 503
    message = 'تعذر الاتصال بقاعدة البيانات'
  }
  if (status >= 500)
    console.error(JSON.stringify({ status, method: req.method, route: req.route?.path }))
  res.status(status).json({ title: STATUS_CODES[status], message })
}
module.exports = { ApiError, requireThat, handleError }
