require('dotenv').config({ quiet: true })
const settings = require('./config/settings')
const connect = require('./infrastructure/database')
const createApp = require('./app')
async function start() {
  const config = settings()
  const db = await connect(config.DATABASE_CONNECTION)
  try {
    return { app: createApp(db, config), db, port: config.PORT }
  } catch (error) {
    await db.close()
    throw error
  }
}
module.exports = start
