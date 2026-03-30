# API Endpoints Reference

## Base URL

```
Development: http://localhost:3000
Swagger UI:  http://localhost:3000/docs
```

## Authentication

All protected endpoints require a JWT token:

```
Authorization: Bearer <access_token>
```

Endpoints marked with `@Public` do not require authentication.

## Error Response Format

```json
{
  "statusCode": 400,
  "message": "Validation failed",
  "error": "Bad Request"
}
```

## Rate Limiting

- **Limit**: 100 requests per minute per IP (configurable)
- **Headers**: `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`

---

## CMS Authentication

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/auth/register` | Public | Register new CMS user |
| POST | `/auth/login` | Public | Login (returns JWT or MFA challenge) |
| POST | `/auth/verify-mfa` | Public | Verify MFA OTP code |
| POST | `/auth/forgot-password` | Public | Request password reset email |
| POST | `/auth/reset-password` | Public | Reset password with token |
| POST | `/auth/change-password` | JWT | Change current password |
| POST | `/auth/set-initial-password` | JWT | Set password on first login |
| POST | `/auth/otp/resend` | Public | Resend OTP code |
| POST | `/auth/refresh` | Public | Refresh access token |
| POST | `/auth/logout` | JWT | Logout (revoke refresh token) |
| GET | `/auth/profile` | JWT | Get current user profile |
| GET | `/auth/login-history` | JWT | Get login history for current user |
| PATCH | `/auth/profile` | JWT | Update current user profile |
| GET | `/auth/entra/login` | Public | Entra ID SSO login redirect |
| GET | `/auth/entra/callback` | Public | Entra ID SSO callback |

## Users

| Method | Endpoint | Roles | Description |
|--------|----------|-------|-------------|
| POST | `/users` | admin | Create user |
| GET | `/users` | admin, manager | List users (paginated) |
| GET | `/users/:id` | admin, manager | Get user by ID |
| PATCH | `/users/:id` | admin | Update user |
| POST | `/users/:id/unlock` | admin | Unlock a locked user account |
| DELETE | `/users/:id` | admin | Soft delete user |

## Accounts

| Method | Endpoint | Roles | Description |
|--------|----------|-------|-------------|
| POST | `/accounts` | admin | Create account |
| GET | `/accounts` | admin, manager | List accounts (paginated) |
| GET | `/accounts/:id` | admin, manager | Get account details |
| PATCH | `/accounts/:id` | admin | Update account |
| DELETE | `/accounts/:id` | admin | Soft delete account |
| GET | `/accounts/:id/contracts` | admin, manager | Get account contracts |
| GET | `/accounts/:id/headcount-history` | admin, manager | Headcount history |
| GET | `/accounts/:id/pocs` | admin, manager | List account POCs |
| POST | `/accounts/:id/pocs` | admin | Create POC |
| GET | `/accounts/:id/contracts/:cid/scopes` | admin, manager | Get contract scopes |
| POST | `/accounts/:id/contracts/:cid/scopes` | admin | Create program scope |

## Employees

| Method | Endpoint | Roles | Description |
|--------|----------|-------|-------------|
| POST | `/employees` | admin, manager | Create employee |
| GET | `/employees` | admin, manager | List all (paginated) |
| GET | `/employees/pending` | admin, manager | List pending approvals |
| GET | `/employees/account/:accountId` | admin, manager | List by account |
| GET | `/employees/:id` | admin, manager | Get employee |
| PATCH | `/employees/:id` | admin, manager | Update employee |
| PATCH | `/employees/:id/approve` | admin, manager | Approve pending employee |
| DELETE | `/employees/:id` | admin | Soft delete employee |

## Cases

| Method | Endpoint | Roles | Description |
|--------|----------|-------|-------------|
| POST | `/cases` | admin, manager, counselor | Create case |
| GET | `/cases` | admin, manager, counselor | List all (paginated) |
| GET | `/cases/account/:accountId` | admin, manager | List by account |
| GET | `/cases/employee/:employeeId` | admin, manager, counselor | List by employee |
| GET | `/cases/:id` | admin, manager, counselor | Get case details |
| PATCH | `/cases/:id` | admin, manager, counselor | Update case |
| DELETE | `/cases/:id` | admin | Soft delete case |
| GET | `/cases/:id/notes` | admin, manager, counselor | Get case notes |
| POST | `/cases/:id/notes` | counselor | Add case note |
| PATCH | `/cases/:id/notes/:noteId` | counselor | Edit own case note |

## Sessions

| Method | Endpoint | Roles | Description |
|--------|----------|-------|-------------|
| POST | `/sessions` | admin, manager, scheduler | Create session |
| GET | `/sessions` | admin, manager | List all (paginated) |
| GET | `/sessions/unscheduled` | admin, scheduler | Unassigned sessions |
| GET | `/sessions/case/:caseId` | admin, manager, counselor | By case |
| GET | `/sessions/case/:caseId/session-limit` | admin, manager | Check session limit |
| GET | `/sessions/provider/:providerId` | admin, manager, counselor | By provider |
| GET | `/sessions/provider/:providerId/schedule` | admin, manager, counselor | Provider schedule |
| GET | `/sessions/:id` | admin, manager, counselor | Get session |
| PATCH | `/sessions/:id` | admin, manager | Update session |
| PATCH | `/sessions/:id/complete` | counselor | Mark complete |
| PATCH | `/sessions/:id/attendance` | counselor | Record attendance |
| PATCH | `/sessions/:id/assign` | admin, scheduler | Assign provider |
| DELETE | `/sessions/:id` | admin | Delete session |

## Providers

| Method | Endpoint | Roles | Description |
|--------|----------|-------|-------------|
| POST | `/providers` | admin | Create provider |
| GET | `/providers` | admin, manager | List all (paginated) |
| GET | `/providers/active` | admin, manager, scheduler | Active providers |
| GET | `/providers/user/:userId` | admin, manager | Get by user ID |
| GET | `/providers/:id` | admin, manager | Get provider |
| PATCH | `/providers/:id` | admin | Update provider |
| DELETE | `/providers/:id` | admin | Soft delete provider |

## Hotline

| Method | Endpoint | Roles | Description |
|--------|----------|-------|-------------|
| POST | `/hotline` | hotline | Create call log |
| GET | `/hotline` | hotline, admin | List logs (paginated) |
| GET | `/hotline/lookup-employee` | hotline | Search employees |
| GET | `/hotline/late-logs` | hotline, admin | Late logged calls |
| GET | `/hotline/call-history/:employeeId` | hotline | Employee call history |
| GET | `/hotline/account/:accountId` | hotline, admin | By account |
| GET | `/hotline/:id` | hotline, admin | Get log details |
| POST | `/hotline/:id/quick-register` | hotline | Quick employee registration |
| POST | `/hotline/:id/link-case` | hotline | Link to case |
| POST | `/hotline/:id/book-session` | hotline | Book session from call |
| PATCH | `/hotline/:id` | hotline | Update log |
| DELETE | `/hotline/:id` | admin | Delete log |

## Critical Cases

| Method | Endpoint | Roles | Description |
|--------|----------|-------|-------------|
| POST | `/critical-cases` | counselor, admin | Flag critical case |
| GET | `/critical-cases` | admin, manager | List all (paginated) |
| GET | `/critical-cases/dashboard` | admin, manager | Dashboard stats |
| GET | `/critical-cases/risk/:riskLevel` | admin, manager | Filter by risk |
| GET | `/critical-cases/case/:caseId` | admin, manager, counselor | By case |
| GET | `/critical-cases/:id` | admin, manager, counselor | Get details |
| PATCH | `/critical-cases/:id` | admin, manager | Update |
| DELETE | `/critical-cases/:id` | admin | Delete |
| GET | `/critical-cases/:id/risk-factors` | admin, manager, counselor | Get risk factors |
| POST | `/critical-cases/:id/risk-factors` | counselor, admin | Add risk factor |
| GET | `/critical-cases/:id/safety-plan` | admin, manager, counselor | Get safety plan |
| POST | `/critical-cases/:id/safety-plan` | counselor, admin | Create safety plan |
| POST | `/critical-cases/:id/notify` | admin, manager | Send crisis notification |
| PATCH | `/critical-cases/:id/review` | admin, manager | Mark reviewed |
| PATCH | `/critical-cases/:id/resolve` | admin, manager | Resolve |

## Assessments

| Method | Endpoint | Roles | Description |
|--------|----------|-------|-------------|
| GET | `/assessments/templates` | admin, counselor | List templates |
| GET | `/assessments/templates/:id` | admin, counselor | Get template |
| POST | `/assessments/submit` | counselor | Submit response |
| GET | `/assessments/results/:employeeId` | admin, counselor | Results by employee |
| GET | `/assessments/results/case/:caseId` | admin, counselor | Results by case |
| GET | `/assessments/account/:accountId/config` | admin | Get account config |
| PUT | `/assessments/account/:accountId/config` | admin | Set account config (replaces all) |

## Roles (Admin Only)

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/roles` | List roles |
| GET | `/roles/:id` | Get role |
| POST | `/roles` | Create role |
| PATCH | `/roles/:id` | Update role |
| DELETE | `/roles/:id` | Delete role |
| GET | `/roles/:id/permissions` | Get permissions |
| POST | `/roles/:id/permissions` | Assign permissions |

## Category Sets

| Method | Endpoint | Roles | Description |
|--------|----------|-------|-------------|
| GET | `/category-sets` | admin | List sets |
| GET | `/category-sets/:id` | admin | Get set |
| POST | `/category-sets` | admin | Create |
| PATCH | `/category-sets/:id` | admin | Update |
| DELETE | `/category-sets/:id` | admin | Delete |

## Content

| Method | Endpoint | Roles | Description |
|--------|----------|-------|-------------|
| GET | `/content/faqs` | any | List FAQs |
| GET | `/content/faqs/category/:category` | any | FAQs by category |
| POST | `/content/faqs` | admin | Create FAQ |
| PATCH | `/content/faqs/:id` | admin | Update FAQ |
| DELETE | `/content/faqs/:id` | admin | Delete FAQ |
| GET | `/content/eap-scope/:accountId` | any | Get EAP scope |

## Email Templates

| Method | Endpoint | Roles | Description |
|--------|----------|-------|-------------|
| GET | `/email-templates` | admin | List templates |
| GET | `/email-templates/:id` | admin | Get template |
| POST | `/email-templates` | admin | Create template |
| PATCH | `/email-templates/:id` | admin | Update template |
| DELETE | `/email-templates/:id` | admin | Delete template |

## Surveys

| Method | Endpoint | Roles | Description |
|--------|----------|-------|-------------|
| POST | `/surveys` | any | Submit survey |
| GET | `/surveys/pending` | any | Pending surveys |
| GET | `/surveys/results` | admin, manager | Survey results |

## Import

| Method | Endpoint | Roles | Description |
|--------|----------|-------|-------------|
| POST | `/import/employees` | admin | Upload CSV/XLSX |
| GET | `/import/jobs` | admin | List import jobs |
| GET | `/import/jobs/:id` | admin | Get job details |

## Export

| Method | Endpoint | Roles | Description |
|--------|----------|-------|-------------|
| GET | `/export/employees` | admin, manager | Export employees |
| GET | `/export/cases` | admin, manager | Export cases |
| POST | `/export/queue` | admin, manager | Queue async export |

## Reports

| Method | Endpoint | Roles | Description |
|--------|----------|-------|-------------|
| GET | `/reports/dashboard` | admin, manager | Main dashboard |
| GET | `/reports/utilization` | admin, manager | Service utilization |
| GET | `/reports/utilization/detailed` | admin, manager | Detailed utilization |
| GET | `/reports/accounts/listing` | admin, manager | Account listing |
| GET | `/reports/account/:accountId` | admin, manager | Account report |
| GET | `/reports/hr-dashboard/:accountId` | hr_poc | HR dashboard |
| GET | `/reports/engagement` | admin, manager | Engagement metrics |
| POST | `/reports/export` | admin, manager | Export report |

## Audit Logs

| Method | Endpoint | Roles | Description |
|--------|----------|-------|-------------|
| GET | `/audit-logs` | admin | Query audit trail (filtered) |

## Health (Public)

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/health` | Liveness probe |
| GET | `/health/ready` | Readiness probe |
| GET | `/health/details` | Detailed metrics |

---

## Mobile Authentication

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/mobile/auth/register` | Public | Employee self-registration |
| POST | `/mobile/auth/login` | Public | Login with company code + employee number |
| POST | `/mobile/auth/verify-otp` | Public | Verify OTP |
| POST | `/mobile/auth/refresh` | Public | Refresh token |
| POST | `/mobile/auth/consent` | JWT | Save data privacy consent |
| GET | `/mobile/auth/consent` | JWT | Get consent status |
| POST | `/mobile/auth/register-dependent` | JWT | Register dependent |

## Mobile Profile

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/mobile/profile` | JWT | Get profile |
| PATCH | `/mobile/profile` | JWT | Update profile |
| PATCH | `/mobile/profile/avatar` | JWT | Upload avatar |
| DELETE | `/mobile/profile/avatar` | JWT | Remove avatar |
| GET | `/mobile/profile/eap-coverage` | JWT | EAP coverage details |
| GET | `/mobile/profile/dependents` | JWT | List dependents |
| DELETE | `/mobile/profile/dependents/:id` | JWT | Soft delete dependent |
| POST | `/mobile/profile/dependents/:id/generate-code` | JWT | Generate registration code |
| POST | `/mobile/profile/change-password` | JWT | Change password |
| PUT | `/mobile/profile/notification-preferences` | JWT | Update notification prefs |
| GET | `/mobile/profile/usage-summary` | JWT | Usage stats |

## Mobile Booking

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/mobile/booking/services` | JWT | Service catalog for employee's account |
| GET | `/mobile/booking/counselors` | JWT | Counselor lookup (optional ?serviceCode filter) |
| GET | `/mobile/booking/sessions/past` | JWT | Past session history |
| GET | `/mobile/booking/sessions/:id` | JWT | Session details by ID |
| POST | `/mobile/booking/consent` | JWT | Record data privacy consent |
| GET | `/mobile/booking/consent` | JWT | Get consent status |
| GET | `/mobile/booking/available-slots` | JWT | Available appointment slots |
| GET | `/mobile/booking/my-bookings` | JWT | My bookings |
| POST | `/mobile/booking` | JWT | Create booking |
| PATCH | `/mobile/booking/:id/reschedule` | JWT | Reschedule |
| PATCH | `/mobile/booking/:id/cancel` | JWT | Cancel |

## Mobile Chat

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/mobile/chat/conversations` | JWT | List conversations |
| POST | `/mobile/chat/send` | JWT | Send message |
| GET | `/mobile/chat/messages/:caseId` | JWT | Get messages |
| POST | `/mobile/chat/messages/:caseId/read` | JWT | Mark as read |
| GET | `/mobile/chat/unread-count` | JWT | Unread count |
| POST | `/mobile/chat/join/:caseId` | JWT | Join chat (SignalR) |
| POST | `/mobile/chat/leave/:caseId` | JWT | Leave chat |

## Mobile Notifications

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/mobile/notifications/register-token` | JWT | Register push token |
| DELETE | `/mobile/notifications/unregister-token/:token` | JWT | Unregister token |
| GET | `/mobile/notifications/tokens` | JWT | Get tokens |
