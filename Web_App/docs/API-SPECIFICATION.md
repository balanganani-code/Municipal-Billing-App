# API catalogue

111 operations. This is a contract, not proof that an external API exists. Full schemas, parameters, authorization and errors are in openapi.yaml. All records are subject to server-side row-level authorization.

| Method | Path | Roles | Response entity |
|---|---|---|---|
| POST | /api/v1/auth/login | Public | AuthSession |
| POST | /api/v1/auth/logout | Public | Acknowledgement |
| POST | /api/v1/auth/refresh | Public | AuthSession |
| POST | /api/v1/auth/forgot-password | Public | Acknowledgement |
| POST | /api/v1/auth/reset-password | Public | Acknowledgement |
| POST | /api/v1/auth/mfa/verify | Public | AuthSession |
| GET | /api/v1/users/me | Citizen,Billing Clerk,Municipal Manager | User |
| PATCH | /api/v1/users/me | Citizen | User |
| GET | /api/v1/users/me/security | Citizen,Billing Clerk,Municipal Manager | Security |
| GET | /api/v1/users/me/sessions | Citizen,Billing Clerk,Municipal Manager | Session |
| GET | /api/v1/accounts | Citizen,Billing Clerk,Municipal Manager | Account |
| GET | /api/v1/accounts/{accountId} | Citizen,Billing Clerk,Municipal Manager | Account |
| GET | /api/v1/accounts/{accountId}/summary | Citizen,Billing Clerk,Municipal Manager | AccountSummary |
| GET | /api/v1/accounts/{accountId}/transactions | Citizen,Billing Clerk,Municipal Manager | Transaction |
| GET | /api/v1/accounts/{accountId}/activity | Citizen,Billing Clerk,Municipal Manager | Transaction |
| GET | /api/v1/properties/{propertyId} | Citizen,Billing Clerk,Municipal Manager | Property |
| GET | /api/v1/properties/{propertyId}/valuation | Citizen,Billing Clerk,Municipal Manager | Valuation |
| GET | /api/v1/properties/{propertyId}/valuation-history | Citizen,Billing Clerk,Municipal Manager | Valuation |
| GET | /api/v1/properties/{propertyId}/rates | Citizen,Billing Clerk,Municipal Manager | Rates |
| GET | /api/v1/accounts/{accountId}/bills | Citizen,Billing Clerk,Municipal Manager | Bill |
| GET | /api/v1/bills/{billId} | Citizen,Billing Clerk,Municipal Manager | Bill |
| GET | /api/v1/accounts/{accountId}/statements | Citizen,Billing Clerk,Municipal Manager | Bill |
| GET | /api/v1/statements/{statementId} | Citizen,Billing Clerk,Municipal Manager | Bill |
| GET | /api/v1/statements/{statementId}/pdf | Citizen,Billing Clerk,Municipal Manager | Bill |
| GET | /api/v1/statements/{statementId}/explanation | Citizen,Billing Clerk,Municipal Manager | Explanation |
| GET | /api/v1/accounts/{accountId}/bill-comparison | Citizen,Billing Clerk,Municipal Manager | Comparison |
| GET | /api/v1/accounts/{accountId}/payments | Citizen,Billing Clerk,Municipal Manager | Payment |
| GET | /api/v1/payments/{paymentId} | Citizen,Billing Clerk,Municipal Manager | Payment |
| POST | /api/v1/payments | Citizen | Payment |
| GET | /api/v1/payments/{paymentId}/status | Citizen,Billing Clerk,Municipal Manager | Payment |
| GET | /api/v1/payments/{paymentId}/receipt | Citizen,Billing Clerk,Municipal Manager | Payment |
| GET | /api/v1/accounts/{accountId}/meters | Citizen,Billing Clerk,Municipal Manager | Meter |
| GET | /api/v1/meters/{meterId} | Citizen,Billing Clerk,Municipal Manager | Meter |
| GET | /api/v1/meters/{meterId}/readings | Citizen,Billing Clerk,Municipal Manager | MeterReading |
| POST | /api/v1/meters/{meterId}/readings | Citizen | MeterReading |
| GET | /api/v1/meters/{meterId}/consumption | Citizen,Billing Clerk,Municipal Manager | Consumption |
| GET | /api/v1/accounts/{accountId}/queries | Citizen,Billing Clerk,Municipal Manager | BillingQuery |
| POST | /api/v1/accounts/{accountId}/queries | Citizen | BillingQuery |
| GET | /api/v1/queries/{queryId} | Citizen,Billing Clerk,Municipal Manager | BillingQuery |
| PATCH | /api/v1/queries/{queryId} | Citizen | BillingQuery |
| GET | /api/v1/queries/{queryId}/timeline | Citizen,Billing Clerk,Municipal Manager | QueryEvent |
| POST | /api/v1/queries/{queryId}/messages | Citizen | QueryEvent |
| POST | /api/v1/queries/{queryId}/attachments | Citizen | BillingQuery |
| GET | /api/v1/accounts/{accountId}/payment-arrangements | Citizen,Billing Clerk,Municipal Manager | PaymentArrangement |
| POST | /api/v1/accounts/{accountId}/payment-arrangements | Citizen | PaymentArrangement |
| GET | /api/v1/payment-arrangements/{id} | Citizen,Billing Clerk,Municipal Manager | PaymentArrangement |
| GET | /api/v1/rebate-types | Citizen,Billing Clerk,Municipal Manager | RebateType |
| GET | /api/v1/accounts/{accountId}/rebates | Citizen,Billing Clerk,Municipal Manager | Rebate |
| POST | /api/v1/accounts/{accountId}/rebates | Citizen | Rebate |
| GET | /api/v1/accounts/{accountId}/refunds | Citizen,Billing Clerk,Municipal Manager | Refund |
| POST | /api/v1/accounts/{accountId}/refunds | Citizen | Refund |
| GET | /api/v1/refunds/{refundId} | Citizen,Billing Clerk,Municipal Manager | Refund |
| GET | /api/v1/accounts/{accountId}/documents | Citizen,Billing Clerk,Municipal Manager | Document |
| GET | /api/v1/documents/{documentId} | Citizen,Billing Clerk,Municipal Manager | Document |
| GET | /api/v1/documents/{documentId}/download | Citizen,Billing Clerk,Municipal Manager | Document |
| POST | /api/v1/documents | Citizen | Document |
| GET | /api/v1/notifications | Citizen,Billing Clerk,Municipal Manager | Notification |
| PATCH | /api/v1/notifications/{id}/read | Citizen | Notification |
| POST | /api/v1/notifications/read-all | Citizen | Notification |
| GET | /api/v1/notification-preferences | Citizen,Billing Clerk,Municipal Manager | NotificationPreferences |
| PATCH | /api/v1/notification-preferences | Citizen | NotificationPreferences |
| GET | /api/v1/admin/customers | Billing Clerk | Customer |
| POST | /api/v1/admin/customers | Billing Clerk | Customer |
| GET | /api/v1/admin/customers/{customerId} | Billing Clerk | Customer |
| PATCH | /api/v1/admin/customers/{customerId} | Billing Clerk | Customer |
| GET | /api/v1/admin/invoices | Billing Clerk,Municipal Manager | Bill |
| GET | /api/v1/admin/invoices/{invoiceId} | Billing Clerk,Municipal Manager | Bill |
| POST | /api/v1/admin/invoices/{invoiceId}/adjustments | Billing Clerk | Adjustment |
| GET | /api/v1/admin/adjustments | Billing Clerk,Municipal Manager | Adjustment |
| GET | /api/v1/admin/adjustments/{id} | Billing Clerk,Municipal Manager | Adjustment |
| POST | /api/v1/admin/adjustments/{id}/approve | Municipal Manager | Adjustment |
| POST | /api/v1/admin/adjustments/{id}/reject | Municipal Manager | Adjustment |
| POST | /api/v1/admin/adjustments/{id}/return | Municipal Manager | Adjustment |
| GET | /api/v1/admin/payments/unallocated | Billing Clerk | Payment |
| POST | /api/v1/admin/payments/{paymentId}/allocations | Billing Clerk | PaymentAllocation |
| GET | /api/v1/admin/payments/{paymentId}/allocations | Billing Clerk | PaymentAllocation |
| GET | /api/v1/admin/queries | Billing Clerk | BillingQuery |
| GET | /api/v1/admin/queries/{id} | Billing Clerk | BillingQuery |
| PATCH | /api/v1/admin/queries/{id} | Billing Clerk | BillingQuery |
| POST | /api/v1/admin/queries/{id}/internal-notes | Billing Clerk | QueryEvent |
| GET | /api/v1/reports/revenue | Municipal Manager,Auditor | Report |
| GET | /api/v1/reports/collections | Municipal Manager,Auditor | Report |
| GET | /api/v1/reports/arrears | Municipal Manager,Auditor | Report |
| GET | /api/v1/reports/payments | Municipal Manager,Auditor | Report |
| GET | /api/v1/reports/queries | Municipal Manager,Auditor | Report |
| GET | /api/v1/reports/adjustments | Municipal Manager,Auditor | Report |
| GET | /api/v1/reports/meter-quality | Municipal Manager,Auditor | Report |
| GET | /api/v1/reports/performance | Municipal Manager,Auditor | Report |
| GET | /api/v1/admin/users | System Administrator | User |
| POST | /api/v1/admin/users | System Administrator | User |
| PATCH | /api/v1/admin/users/{id} | System Administrator | User |
| GET | /api/v1/admin/roles | System Administrator | Role |
| GET | /api/v1/admin/permissions | System Administrator | Permission |
| PATCH | /api/v1/admin/users/{id}/roles | System Administrator | Role |
| GET | /api/v1/admin/audit-events | System Administrator,Auditor,Municipal Manager,Billing Clerk | AuditEvent |
| GET | /api/v1/admin/audit-events/{id} | System Administrator,Auditor,Municipal Manager,Billing Clerk | AuditEvent |
| GET | /api/v1/admin/system/health | System Administrator | SystemHealth |
| GET | /api/v1/admin/integrations | System Administrator | IntegrationStatus |
| GET | /api/v1/admin/integrations/{id} | System Administrator | IntegrationStatus |
| POST | /api/v1/rebates/{id}/renew | Citizen | Rebate |
| GET | /api/v1/workspace | Citizen,Billing Clerk,Municipal Manager,System Administrator,Auditor | Workspace |
| GET | /api/v1/search | Citizen,Billing Clerk,Municipal Manager,System Administrator,Auditor | SearchResult |
| POST | /api/v1/auth/register | Public | Acknowledgement |
| POST | /api/v1/auth/verify-account | Public | Acknowledgement |
| GET | /api/v1/admin/configuration | System Administrator | Configuration |
| PATCH | /api/v1/admin/configuration | System Administrator | Configuration |
| POST | /api/v1/payments/callback | Payment provider (signed callback) | Payment |
| GET | /api/v1/reports/billing | Municipal Manager,Auditor | Report |
| GET | /api/v1/reports/allocations | Municipal Manager,Auditor | Report |
| GET | /api/v1/reports/consumption | Municipal Manager,Auditor | Report |
| GET | /api/v1/properties/{propertyId}/arrears-ageing | Citizen,Billing Clerk,Municipal Manager | ArrearsAgeing |

## Frontend bootstrap extension
GET /api/v1/workspace returns a Workspace matching src/domain/models.ts State. Return all array keys, with empty arrays for unauthorized entity types; a citizen receives only owned accounts and no internal query notes, staff users, staff audit or management data. Never expose unfiltered city-wide state. Financial totals come from authoritative services. Replace the bootstrap with paginated feature repositories when municipal volume requires it.

## Contract differences
Payment creation produces a PaymentIntent; its signed callback authorizes the result, not the client. The current packaged UI uses a sandbox result selector only in development. Production gateway redirection/callback UX needs provider-specific integration. Production document upload uses multipart binary rather than the local base64 fixture. API production mode requires backend deployment, identity registration and end-to-end contract validation before use.
