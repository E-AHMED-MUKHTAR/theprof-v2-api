# Safe upgrade and rollback

## Before any write

1. Freeze writes for cutover. Take a consistent snapshot of the database and securely back up the old release and its encryption settings. Verify restore on an isolated replica set. Compare counts, several decrypted records, account balances, entitlement history and the actual historical clock zone. Never use a live database for tests.
2. Rehearse on the restored copy. Use the old literal SECRET_KEY and initialization_vector_key (32 and 16 UTF-8 bytes). Supply a fresh SESSION_SECRET and an independent ADMIN_API_KEY. Set APP_TIMEZONE explicitly. The previous timestamp format omitted offsets. Resolve ambiguous daylight-saving times against source records.
3. Run `npm run migrate -- --dry-run`. The default command also performs a dry run. The raw collection scan checks code uniqueness, account relationships, decryptability, active-record expiration syntax, amounts, dotted purchases and content links. Output contains counts only. A nonzero invalid count blocks writes and returns a failing exit code. Reconcile invalid rows from authoritative records, including floating-point remnants, repeated codes and orphaned lectures. Do not automatically round balances or assign disputed purchases.
4. Legacy purchases record a month number with no grade. The migration attributes these to the student's current grade. Check prior grade changes and previously reused IDs against receipts before enabling access. Missing months count as retired purchases and reserve their identifiers. Confirm these are genuine retirements. The database alone cannot resolve historic ownership ambiguities.
5. Run `npm run migrate -- --apply` only after validation and backup. This creates unique teacherID and studentCode indexes and a student owner/status/order index. It raises embedded counters with idempotent maximum updates in batches of 250. No records are dropped. The batches are resumable, not a single transaction. If interrupted, keep writes frozen and rerun validation and apply. Recheck counts and inspect the indexes. Startup creates TTL indexes for new session and rate limit collections.
6. Test legacy login, approval, purchase, grade change and renewal on staging. Deploy only after client updates below. Stop all old writers before enabling new writes.

## Client rollout

Move teacher creation behind a trusted backend which adds X-Admin-Key. Never ship the key in the app. Handle both old and new purchase responses during rollout by checking the old success message only on the old release. The new release uses 200 for success and 409 for duplicate purchases. Accept 200 for student edits and send grade on ambiguous lecture or slider deletes. Reauthenticate all users. Old sessions remain isolated and must expire or be retired according to the operator's retention policy. Review prior session exposure and reset affected credentials.

## Storage and reversal

Keep the original collection names, string balances, date format, isCenter string for students and dotted boughtMonths. New previousGrades maps preserve inactive-grade purchases. New protected fields use a v2 prefix. Legacy values are read with the old key. Updating a phone writes the new format. No bulk re-encryption occurs. Maintain both keys until a separately verified rotation.

Before any application writes, the old release ignores extra counters. Keep a record of preexisting indexes and remove only newly added indexes if rollback requires it. After new writes, the old application cannot read v2 values or previousGrades. Freeze traffic, retain a snapshot of the failed rollout, restore the prior snapshot into a separate database and reconcile intervening charges, registrations and edits before switching back. Never restore over live financial records. Prefer a forward fix when reconciliation is incomplete.
