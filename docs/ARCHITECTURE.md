# Architecture and invariants

The persistent process and serverless adapter share runtime.js. Startup validates configuration, opens one Mongoose connection and verifies the transaction topology and indexes. The serverless adapter caches the initialization promise per warm instance and clears it on failure. The local listener drains connections on SIGINT or SIGTERM.

The Express application composes security headers, browser-origin checks, distributed request counters, bounded parsers, sessions and three routers. The endpoint adapter validates an allowlisted request shape before delegating to a service. Teacher endpoints derive ownership from the authenticated session. Express 5 forwards rejected operations to the last error middleware.

## Data boundaries

- profteachers owns embedded months, classes, slides and notifications. A content transaction reads only the relevant arrays and counters, validates references and applies a scoped push or pull. The YouTube call happens outside the retryable transaction.
- profstudents references teacherID through assignedTeacher. Missing admissionStatus supports legacy directly enrolled students. Waiting blocks access. A valid future expiration is required even when codeStatus is Active. The displayed dashboard counts derive from the clock. codeStatus is a cached label refreshed on entry, approval and renewal.
- The first successful login binds an unclaimed device with a conditional update. Purchase requires the same session, code, device, grade and an active subscription.
- The purchase transaction reads the authoritative price and student snapshot, checks membership and funds and writes both the teacher revision and student balance plus entitlement. Concurrent changes force a retry. This includes a simultaneous month deletion. A later intentional deletion retires the entitlement without issuing a refund.
- The session store shares the Mongo client. No password is stored in the session. Database-backed fixed-window counters are shared across instances.

The HTTP composition root injects models, field protection, serializers and the video metadata provider. Tests use the same persistence and request stack with a replacement metadata provider.
