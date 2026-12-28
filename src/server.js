const start = require('./runtime')
async function listen() {
  const { app, db, port } = await start()
  const server = app.listen(port, () => console.log('Listening on port ' + port))
  function shutdown() {
    const timer = setTimeout(() => process.exit(1), 15000).unref()
    server.close(async () => {
      try {
        await db.close()
      } catch {
        process.exitCode = 1
      }
      clearTimeout(timer)
    })
  }
  server.on('error', () => {
    console.error('HTTP startup failed')
    process.exitCode = 1
    shutdown()
  })
  process.once('SIGTERM', shutdown)
  process.once('SIGINT', shutdown)
}
listen().catch((error) => {
  console.error(error.name)
  console.error(error.issues?.map(issue => ({
    field: issue.path.join('.'),
    message: issue.message
  })) ?? error.code)
  process.exitCode = 1
})
