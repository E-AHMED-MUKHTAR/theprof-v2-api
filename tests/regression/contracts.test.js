process.env.APP_TIMEZONE = 'UTC'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { active, period, format } = require('../../src/modules/students/subscription')
const { cents, amount, holdings } = require('../../src/modules/students/purchases')
test('accepted is not a substitute for a valid expiration', () => {
  const now = new Date('2024-01-31T15:00:00Z')
  const s = { admissionStatus: 'accepted', ...period(now) }
  assert.equal(s.expireDate, '29/02/2024 - 03:00:00 PM')
  assert.ok(active(s, now))
  assert.ok(!active(s, new Date('2024-02-29T15:00:00Z')))
  assert.ok(!active({ ...s, expireDate: 'invalid' }, now))
  assert.ok(!active({ ...s, admissionStatus: 'Waiting' }, now))
  assert.equal(format(now), s.activateDate)
})
test('decimal subtraction and grade-specific legacy purchases', () => {
  assert.equal(amount(cents('0.30') - cents(0.1)), '0.2')
  for (const bad of ['', '-1', '0.001', '1e3', null, Infinity]) assert.throws(() => cents(bad))
  const s = { studentGrade: '2', boughtMonths: '.1..11.' }
  assert.deepEqual([...holdings(s, 2)], [1, 11])
  assert.equal(holdings(s, 3).size, 0)
})
