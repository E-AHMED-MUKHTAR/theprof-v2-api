const { randomInt } = require('node:crypto')
const { ApiError } = require('./errors')
module.exports = async function issue(model, data, field, length) {
  for (let attempt = 0; attempt < 32; attempt++) {
    const code = String(randomInt(10 ** length)).padStart(length, '0')
    try {
      return (await model.create({ ...data, [field]: code })).toObject({ flattenMaps: true })
    } catch (err) {
      if (err.code !== 11000 || !err.keyPattern?.[field]) throw err
    }
  }
  throw new ApiError(503, 'تعذر إصدار كود جديد')
}
