---
'@cadenway/contracts': minor
'@cadenway/api-client': minor
---

Add the audit log of an organization: `GET /v1/organization/audit-log` (`listAuditLog`) and its CSV export `GET /v1/organization/audit-log/export` (`exportAuditLog`), for the owner and the admins, with the internal routes `listAuditLogInternal` and `exportAuditLogInternal` of organization-service. Entries are shared in `components/audit-log.yaml`; organization-service records its own actions and the `subscription.changed.v1` and `quota.threshold-reached.v1` facts of billing-service, keeps them 90 days (2 years on `enterprise`) and receives the client address from the gateway in `X-Forwarded-For`.
