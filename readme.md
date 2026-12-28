# The Prof education API

Express 5, JavaScript, Mongoose 9 and MongoDB. This distribution targets the 21 routes in commit `073d78a773973eec72a1f80464eeb9ffb5ae1cfd`. Read [the migration guide](MIGRATION_GUIDE.md) before connecting to existing data.

## Local setup

1. Use Node 24 with npm 11. Run `npm ci` in the directory containing package.json. Keep bcrypt installation enabled.
2. Use a disposable MongoDB replica set or a dedicated Atlas development database. Transactions require a replica set or sharded cluster. For a local example with mongod and mongosh installed, run the following in separate terminals. Use an empty directory on first setup.

```sh
mkdir -p ../prof-local-db
mongod --dbpath ../prof-local-db --bind_ip 127.0.0.1 --port 27017 --replSet rs0
```

```sh
mongosh --eval 'rs.initiate({_id:"rs0",members:[{_id:0,host:"127.0.0.1:27017"}]})'
cp .env.example .env
```

3. Set the database URI including a database name. Supply a YouTube Data API key. For a new database only, generate independent secrets locally, for example using `openssl rand -hex 32` separately for SESSION_SECRET and ADMIN_API_KEY. Use `openssl rand -base64 24` for SECRET_KEY and `openssl rand -base64 12` for initialization_vector_key. These last two strings are interpreted literally as UTF-8 bytes. Never commit real values.
4. Match APP_TIMEZONE to the previous server's IANA timezone. Set ALLOWED_ORIGINS to exact comma-separated browser origins including the API origin if it hosts a UI. No trailing slash. Native clients may omit Origin. Keep TRUST_PROXY_HOPS at zero for a direct connection.
5. Run `npm run migrate -- --dry-run` and review the counts. For existing data, follow the guide. Run `npm run dev` for watch mode or `npm start` for the local HTTP listener. The default port is 5000. A GET to /theprof/teachers/see/requested/from/student without a session should return 401.

## Testing and delivery

Run `npm run check` for lint, formatting checks and tests. `npm run format` rewrites formatting. `npm test` and `npm run test:coverage` launch a fresh local replica set. The first run can download a MongoDB binary. To use an installed version set MONGOMS_SYSTEM_BINARY to the absolute executable path and MONGOMS_VERSION to its matching version. Tests never use the configured application URI. Run `npm audit` independently.

## Deployment

Use `npm ci --omit=dev` and `npm start` for a persistent HTTP service. Terminate TLS at a trusted proxy, set NODE_ENV=production, supply HTTPS origins and set TRUST_PROXY_HOPS to the verified proxy count. Restrict direct access to the origin server. Test the Secure cookie in a browser. Use a same-site API hostname. Keep the administrative key in a privileged server or operator tool.

For Vercel, use the extracted project root, Node 24 and the supplied vercel.json rewrite to api/index.js. Configure environment values in project settings, network access to the database, a stable session secret and an appropriate connection budget per instance. Use a preview environment and a separate staging database first. Verify proxy forwarding, cookie persistence, an authorized purchase and YouTube metadata before switching traffic. Startup creates indexes and requires the corresponding permissions. Review the [test report](TEST_REPORT.md) for deployment limits.

[API reference](docs/API.md) · [Architecture](docs/ARCHITECTURE.md) · [Bug fixes](BUG_FIXES.md) · [Refactoring](REFACTORING_REPORT.md) · [Performance](PERFORMANCE_REPORT.md) · [Security](SECURITY_REPORT.md)
