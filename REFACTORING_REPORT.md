# Refactoring and review

The original controller files mixed HTTP handling, date parsing, encryption, persistence and session updates. The new app.js is the route inventory and dependency composition root. Services own the workflows. Mongoose models are injected directly where a separate repository would only forward calls. Zod contracts preserve the original spelling differences between creation and editing. Explicit serializers replace private document access.

The four content types share transaction, projection and response logic. The video adapter takes a request function and exposes a metadata provider. A test provider can satisfy the same contract without networking. The runtime selects connection, environment and deployment behavior. No inheritance hierarchy is required.

Removed overlapping date and session packages, the external crypto package, unused token and HTML parsing dependencies, Axios, the async wrapper and nodemon. Luxon handles calendar arithmetic, native fetch handles metadata and Node watch mode handles local reloads. Mongoose and the MongoDB driver were updated together after dependency auditing.

## Review passes

1. Backend review checked admission, renewal, zero balances and student edits. Added an optional stale-write precondition.
2. Architecture review separated startup, service composition and deployment adapters.
3. Database review checked collisions, first-device races, transaction retries, grade transfer and retired month numbers.
4. Defensive review checked password filtering, role replacement, cookie flags, log redaction and legacy data reads.
5. Performance review reduced content projections, avoided dashboard writes and checked purchase lookup costs.
6. QA review compared the original router inventory and exercised the API on a disposable replica set. A duplicate fixture was rejected by the real index. The test now asserts that rejection and uses a separate malformed row to verify migration blocking.
7. Final review checked module paths, dependency references, formatting, archive contents and the clean extraction procedure.

These are review passes by the implementer. An external production sign-off remains with the operator.
