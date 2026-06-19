# Security Checklist — Canteen Management System

## Authentication & Sessions
- [x] bcrypt password hashing (12 rounds)
- [x] JWT access tokens (15min TTL), refresh tokens (30d)
- [x] Refresh token stored as SHA-256 hash in DB
- [x] Token revocation via Redis blacklist on logout
- [x] Session invalidation on role change or deactivation
- [x] Admin MFA required (TOTP via otplib)
- [x] MFA secret encrypted at rest (AES-256-GCM)
- [x] Login rate limiting: 5 attempts → 15min lockout
- [x] Locked accounts cannot authenticate

## RFID Security
- [x] Card UIDs stored only as SHA-256 hash (never plaintext)
- [x] RFID scan rate limiting: 5 failures/min per card (Redis)
- [x] Failed scan counter tracked per card
- [x] Expired/blocked/inactive cards rejected with appropriate messages
- [x] All scans logged in rfid_scan_logs (audit trail)

## Payment & PCI
- [x] No raw card data stored or logged
- [x] Razorpay signature verification on every webhook
- [x] Idempotency keys on all payment records
- [x] Gateway raw response stored for audit (not displayed to users)
- [x] Refund amount validation (cannot exceed original payment)
- [x] Payment status polling with timeout (5 min)

## API Security
- [x] Helmet.js (security headers: HSTS, X-Frame-Options, CSP)
- [x] CORS restricted to known origins
- [x] Input validation with Zod on all endpoints
- [x] Parameterised queries via Prisma (no raw SQL injection risk)
- [x] Rate limiting (200 req/min global, 10/15min on auth)
- [x] RBAC enforced via middleware on every protected route
- [x] Row-Level Security (RLS) in PostgreSQL for employee data isolation
- [x] Operator delegation via `operator_permissions` table

## Data Protection
- [x] PII encrypted at rest (MFA secrets)
- [x] Soft delete for users (30-day retention for GDPR/PDPA)
- [x] Wallet balances checked with DB row-lock before debit
- [x] Immutable audit log (PostgreSQL RULE prevents UPDATE/DELETE)
- [x] All admin actions audit-logged with actor, timestamp, IP

## Kiosk / Electron
- [x] `contextIsolation: true` in Electron BrowserWindow
- [x] `nodeIntegration: false` — no Node.js in renderer
- [x] `sandbox: true` on web preferences
- [x] DevTools disabled in production
- [x] Context menu disabled in production
- [x] Single-instance lock (no duplicate kiosk processes)
- [x] Content Security Policy via session.defaultSession
- [x] Navigation guard prevents leaving app URL

## Infrastructure
- [x] HTTPS enforced everywhere (TLS 1.2+)
- [x] Secrets in environment variables (never hardcoded)
- [x] Redis session data with appropriate TTLs
- [x] Database connection pooling via Prisma
- [x] Winston structured logging (no secrets in logs)

## Known Gaps / TODOs
- [ ] Biometric fallback for Admin if RFID reader unavailable
- [ ] HSM for encryption key management (currently env var)
- [ ] Penetration testing before production deployment
- [ ] WAF (Web Application Firewall) in front of API
- [ ] Database backup encryption verification
- [ ] Employee data purge automation (30 days post-offboarding cron)
