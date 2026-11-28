---
'@cadenway/contracts': minor
'@cadenway/api-client': minor
---

Add the personal status message of the current user: the public and internal routes to read, set
and clear it, with its version as `ETag` and an optional `If-Match` on the save and the clear
(`412 request.version-mismatch`), the shared status message schemas (a pictogram, one line of at
most 80 UTF-16 code units and a `clearAfter` choice that identity-service turns into `clearsAt`,
with the version of the message), and the `user.status-message-changed.v1` event of
identity-service.
