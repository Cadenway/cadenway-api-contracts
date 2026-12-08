---
'@cadenway/contracts': minor
'@cadenway/api-client': minor
---

Make the creation of an organization safe to retry: `POST /v1/organizations` accepts an optional
`Idempotency-Key`, a UUIDv7 scoped to the caller's account. organization-service records the first
final answer of the key, the original `201` with the same organization or a final refusal, atomically
with it, and replays it for 24 hours from the commit, so a delayed original never creates after a
refused retry. A per-account replay record budget bounds fresh keys, as for keyed invitation
batches: when it is used up, a fresh key answers `429 organization.keyed-creation-limit-reached`
with `Retry-After`, creating and recording nothing, while keys that already have a record or a
reservation are always served. Another body answers
`422 idempotency.key-reused` and a request still running `409 idempotency.request-in-progress`.
Without a replay record, organization-service accepts a key as a new creation only when its UUIDv7
timestamp lies between 1 hour before and 5 minutes after its own clock, and answers
`422 idempotency.key-expired` otherwise, so a retry never runs as a fresh creation after the record
is purged, whatever the client clock does. organization-service gains the keyed route
`POST /internal/v1/organization-creations`, which the gateway calls for keyed creations. Every
answer organization-service gives at or after the replay lookup carries the new
`Idempotency-Key-Status` header (`recorded`, `replayed` or `refused`), which proves the key was
honoured; the gateway passes it on, problem answers included, never adds it, turns an internal answer without it into
`503 upstream.unavailable` with `Retry-After`, and exposes both headers to the allowed web origins
through CORS. `GET /v1/me` gains the optional `Idempotency-Key-Support` header, which that gateway
release sets to `organization-creation` and exposes, so that replay protection is proven before the
first creation of a session. `422 idempotency.key-reused` tells the client that an earlier submission of the key
created an organization. Clients retry an unknown outcome automatically only with the same
key, once that proof was seen, as the account that submitted it, and stop after 1 hour as a
courtesy. Temporary conditions (reauthentication, another account signed in, `Retry-After`) only
pause sending; terminal ones (no proof, the deadline, `key-expired`, sign-out, a final answer) end
it. The rollout follows a documented deployment barrier (organization-service, then the gateway,
then clients sending keys).
