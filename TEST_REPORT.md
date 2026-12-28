# Verification record

Source reference 073d78a773973eec72a1f80464eeb9ffb5ae1cfd. Local Linux run with Node 24.24.0, npm 11.21.3 and an isolated MongoDB 7.0.14 single-member replica set. The binary was verified against its published SHA-256 digest and supplied through MONGOMS_SYSTEM_BINARY and MONGOMS_VERSION. MongoDB 8.0.12 did not start in this environment because its allocator could not read CPU topology. The tests disable Unix sockets and use loopback TCP.

| Check                                                                  | Recorded result                                                                                                             |
| ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Original npm test                                                      | Failed because the supplied script explicitly exited with an error and contained no tests                                   |
| Original disposable HTTP baseline                                      | Reproduced the login, expiration, purchase and cascade failures in BUG_FIXES.md                                             |
| npm run format and npm run lint                                        | Passed                                                                                                                      |
| npm run check                                                          | ESLint, Prettier checks and the automated suite passed                                                                      |
| npm run test:coverage                                                  | 15 passed, 0 failed. Node reported 98.61% line, 91.70% branch and 94.29% function coverage for the instrumented src tree    |
| npm audit                                                              | 0 known vulnerabilities reported after upgrading driver dependencies                                                        |
| Original router signatures compared with the assembled Express routers | All 21 method and path pairs matched                                                                                        |
| Static local require graph and dependency review                       | All 24 source, adapter, migration and test files reachable from entry points, no unresolved local paths or circular imports |

The suite runs the server entry point in a subprocess, sends HTTP requests, checks SIGTERM shutdown, invokes the serverless handler locally, runs migration dry-run and apply against synthetic records and checks repeatability. Tests also cover secure cookie flags, old session rejection, concurrent content IDs, device binding, eight concurrent requests for one month and two orders competing for one balance. A deliberate upstream failure and simulated database and internal errors produce sanitized 502, 503 and 500 log entries.

Coverage excludes the standalone migration script, api directory and test files from percentages. Those entry points are exercised separately. Percentages depend on Node and the paths executed. Mocked YouTube calls do not establish real API access. The deployed Vercel routing, actual frontend and mobile consumers, remote CI matrix, production data, external credentials, disaster recovery and production load remain unverified. This report provides local evidence only.

## Clean archive rehearsal

The extracted distribution passed npm ci (234 packages), npm ls --all, npm run check, npm run test:coverage and npm audit. Both npm start and npm run dev served the expected 401 on the protected waiting-list route without credentials. The archive inspection covered 42 files and excluded local configuration, dependencies, VCS metadata and logs. npm 11 warned about the bcrypt native install script lacking an explicit allowScripts policy. The locked bcrypt build loaded successfully and the integration suite exercised hashing and comparison. Review the locked native dependency when configuring stricter installation policies.
