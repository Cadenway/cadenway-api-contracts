---
'@cadenway/contracts': minor
'@cadenway/api-client': minor
---

Add the audit log of an organization: `GET /v1/organization/audit-log` (`listAuditLog`) and its CSV export `GET /v1/organization/audit-log/export` (`exportAuditLog`), for the owner and the admins, with the internal routes `listAuditLogInternal` and `exportAuditLogInternal` of organization-service. Entries are shared in `components/audit-log.yaml`; organization-service records its own actions and the `subscription.changed.v1` and `quota.threshold-reached.v1` facts of billing-service, keeps them 90 days (2 years on `enterprise`) and receives the client address from the gateway in `X-Forwarded-For`.

Add the reusable invitation link of an organization: `GET`, `POST` and `DELETE /v1/organization/invitation-link` (`getInvitationLink`, `createInvitationLink`, `disableInvitationLink`) and `POST /v1/organization/invitation-link/regenerate` (`regenerateInvitationLink`) for the owner and the admins, then `POST /v1/invitation-links/inspection` (`inspectInvitationLink`, no session) and `POST /v1/invitation-links/acceptance` (`acceptInvitationLink`) for the person who joins at `<web application>/join#token=<token>`, with their internal routes. The link grants `member`, works 1, 7 or 30 days and may be kept to one address domain. `member.joined.v1` gains the optional `invitationLinkId`; `join` becomes a reserved organization address; the audit log gains the `invitation-link.*` actions.
