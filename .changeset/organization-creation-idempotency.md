---
'@cadenway/contracts': minor
'@cadenway/api-client': minor
---

Make the creation of an organization safe to retry: `POST /v1/organizations` accepts an optional
`Idempotency-Key`, scoped to the caller's account, whose replay returns the original `201` with the
same organization for 24 hours; another body answers `422 idempotency.key-reused` and a request still
running `409 idempotency.request-in-progress`. organization-service gains the keyed route
`POST /internal/v1/organization-creations`, which the gateway calls for keyed creations.
