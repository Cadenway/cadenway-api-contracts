---
'@cadenway/contracts': minor
'@cadenway/api-client': minor
---

Show the status message of a member to the organizations of the account, and relay its changes
live.

- `GET /v1/members`, `QUERY /v1/members` and `GET /v1/members/{memberId}` carry the optional
  `statusMessage` (`StatusMessage` or `null`, expiry applied at the read) and
  `statusMessageVersion` of each member, with `Cache-Control: private, no-store`. The member `ETag`
  stays the version of the membership.
- identity-service gains `POST /internal/v1/status-messages/lookup`, which the gateway calls after
  organization-service with the accounts of the members it answered. It returns only accounts that
  are members of the organization of the token.
- organization-service gains `GET /internal/v1/users/{userId}/memberships` for realtime-gateway.
- realtime-gateway consumes identity-service's `user.status-message-changed.v1` (new event name,
  payload type and validator in the realtime-gateway events module). It sends the empty notice
  `user.status-message-changed.v1` to the account's own connections, and
  `member.status-message-changed.v1`, naming only the local membership, to the room of each
  organization of the account, for its owner, admins and members. Both carry the status message
  `version`, and clients read again only for a greater version.
