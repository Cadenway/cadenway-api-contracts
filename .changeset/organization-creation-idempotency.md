---
'@cadenway/contracts': minor
'@cadenway/api-client': minor
---

Make the creation of an organization safe to retry: `POST /v1/organizations` accepts an optional
`Idempotency-Key`, scoped to the caller's account, whose replay returns the original `201` with the
same organization for 24 hours; another body answers `422 idempotency.key-reused` and a request still
running `409 idempotency.request-in-progress`. organization-service gains the keyed route
`POST /internal/v1/organization-creations`, which the gateway calls for keyed creations. Every
answer of a keyed creation carries the new `Idempotency-Key-Status` header (`recorded`, `replayed`
or `refused`), which proves the key was honoured and which the gateway exposes to the allowed web
origins through CORS. Clients retry an unknown outcome automatically only with the same key, once
that proof was seen, and for at most 1 hour after the first submission of the key, well inside the
24 hours the replay record lives from the commit of the creation. Only an answer that carries the
header resolves a pending creation, and a pending creation is resent only as the account that
submitted it. The rollout follows a documented deployment barrier
(organization-service, then the gateway, then clients sending keys).
