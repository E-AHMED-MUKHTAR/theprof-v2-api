const mongoose = require('mongoose')
const models = require('./models')
async function connect(uri) {
  const db = await mongoose
    .createConnection(uri, {
      serverSelectionTimeoutMS: 5000,
      maxPoolSize: 12,
      autoIndex: false,
      autoCreate: false,
    })
    .asPromise()
  db.on('error', () => console.error('Database connection error'))
  try {
    const hello = await db.db.command({ hello: 1 })
    if (!hello.setName && hello.msg !== 'isdbgrid') throw Error('Replica set required')
    const { Teacher, Student } = models(db)
    await Promise.all([
      Teacher.createIndexes(),
      Student.createIndexes(),
      db.collection('sessions_v2').createIndex({ expires: 1 }, { expireAfterSeconds: 0 }),
      db.collection('request_limits').createIndex({ expires: 1 }, { expireAfterSeconds: 0 }),
    ])
    return db
  } catch (error) {
    await db.close()
    throw error
  }
}
module.exports = connect
