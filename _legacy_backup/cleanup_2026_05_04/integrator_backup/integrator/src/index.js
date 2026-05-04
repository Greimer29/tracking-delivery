import 'dotenv/config'

function required(name, fallback = '') {
  return process.env[name] || fallback
}

function printConfig() {
  const cfg = {
    sqlServerHost: required('SQLSERVER_HOST', '127.0.0.1'),
    sqlServerDb: required('SQLSERVER_DATABASE', 'corporate_db'),
    mysqlHost: required('MYSQL_TRACKING_HOST', '127.0.0.1'),
    mysqlDb: required('MYSQL_TRACKING_DATABASE', 'tracking_db'),
    syncIntervalMs: Number(required('SYNC_INTERVAL_MS', '30000')),
  }

  console.log('[integrator] starting with config:', cfg)
}

async function run() {
  printConfig()
  console.log('[integrator] TODO: read SaDev from SQL Server and sync to MySQL tracking')
}

run().catch((error) => {
  console.error('[integrator] fatal error', error)
  process.exit(1)
})
