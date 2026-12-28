const { DateTime } = require('luxon')
const pattern = 'dd/MM/yyyy - hh:mm:ss a'
function local(date) {
  return DateTime.fromJSDate(date, { locale: 'en-US', zone: process.env.APP_TIMEZONE || 'UTC' })
}
function format(date = new Date()) {
  return local(date).toFormat(pattern)
}
function period(now = new Date()) {
  return {
    activateDate: format(now),
    expireDate: local(now).plus({ months: 1 }).toFormat(pattern),
    codeStatus: 'Active',
  }
}
function active(s, now = new Date()) {
  if (s.admissionStatus && s.admissionStatus !== 'accepted') return false
  const expires = DateTime.fromFormat(s.expireDate || '', pattern, {
    locale: 'en-US',
    zone: process.env.APP_TIMEZONE || 'UTC',
  })
  return expires.isValid && expires.toMillis() > now.getTime()
}
module.exports = { format, active, period }
