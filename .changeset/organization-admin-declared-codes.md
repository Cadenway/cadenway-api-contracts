---
'@cadenway/contracts': patch
'@cadenway/api-client': patch
---

Declare the codes organization-service already answers on the organization administration routes. `createInvitationLink`, `regenerateInvitationLink` and `requestOwnershipTransfer`, with their internal twins, declare `429 rate-limit.exceeded` with `Retry-After` and `details.nextAvailableAt` when the organization made 60 fresh keyed writes of that operation in the last hour; a retry with the key of an earlier write still replays and is never counted. The owner-side ownership transfer routes (`GET`, `POST` and `DELETE /v1/organization/ownership-transfer` and their internal twins) state `404 organization.not-found` for a caller who is not a member, with an example on each internal response.
