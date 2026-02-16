# Penetration Testing Plan - PowerVision Backend

**Version:** 1.0
**Last Updated:** February 12, 2026
**Owner:** Security Team
**Review Frequency:** Quarterly

---

## Overview

This document outlines the penetration testing strategy for the PowerVision EAP platform backend. It defines scope, methodology, tools, schedule, and procedures for conducting security assessments.

---

## Objectives

1. **Identify vulnerabilities** before attackers can exploit them
2. **Validate security controls** implemented in the application
3. **Assess compliance** with HIPAA, SOC 2 Type II requirements
4. **Provide remediation guidance** for discovered vulnerabilities
5. **Establish baseline** security posture for ongoing improvements

---

## Scope

### In-Scope Systems

**Production-like Environments:**
- UAT (User Acceptance Testing) environment - **PRIMARY TARGET**
- Staging environment - **SECONDARY TARGET**
- **NEVER production** without explicit written approval from CTO

**API Endpoints:**
- All REST API endpoints (`/api/*`)
- Mobile API endpoints (`/mobile/*`)
- CMS API endpoints (`/cms/*`)
- Authentication endpoints (`/auth/*`)
- File upload/download endpoints (`/files/*`)

**Infrastructure:**
- Azure Kubernetes Service (AKS) cluster
- Azure PostgreSQL database
- Azure Redis Cache
- Azure Blob Storage
- Azure Key Vault integrations

### Out-of-Scope

- **Social engineering attacks** on employees
- **Physical security** of Azure data centers
- **DoS/DDoS attacks** (separate availability testing)
- **Production environment** (unless explicitly approved)
- **Third-party services** (Microsoft Graph, Outlook, Azure services)

---

## Testing Methodology

### OWASP Testing Framework

Following **OWASP Web Security Testing Guide v4.2**:

1. **Information Gathering** (WSTG-INFO)
   - Fingerprinting application stack
   - Identifying entry points
   - Mapping API endpoints

2. **Configuration Testing** (WSTG-CONF)
   - Testing HTTP methods
   - Testing for default credentials
   - Reviewing infrastructure configurations

3. **Identity Management** (WSTG-IDNT)
   - Testing role definitions
   - Testing user registration
   - Testing account provisioning

4. **Authentication Testing** (WSTG-ATHN)
   - Testing credentials transport over encrypted channel
   - Testing for default/weak credentials
   - Testing password policy
   - Testing remember me functionality
   - Testing for weak security question/answer
   - Testing for bypassing authentication schema
   - Testing for weak password change/reset
   - Testing for weaker authentication in alternative channel

5. **Authorization Testing** (WSTG-ATHZ)
   - Testing directory traversal
   - Testing for bypassing authorization schema
   - Testing for privilege escalation
   - Testing for insecure direct object references (IDOR)

6. **Session Management** (WSTG-SESS)
   - Testing for session management schema
   - Testing for cookies attributes
   - Testing for session fixation
   - Testing for session timeout
   - Testing for session puzzling
   - Testing for CSRF

7. **Input Validation** (WSTG-INPV)
   - Testing for SQL injection
   - Testing for LDAP injection
   - Testing for XML injection
   - Testing for SSI injection
   - Testing for XPath injection
   - Testing for code injection
   - Testing for command injection
   - Testing for format string injection
   - Testing for incubated vulnerability
   - Testing for HTTP parameter pollution
   - Testing for HTTP splitting/smuggling

8. **Error Handling** (WSTG-ERRH)
   - Testing for improper error handling
   - Testing for stack traces

9. **Cryptography** (WSTG-CRYP)
   - Testing for weak SSL/TLS ciphers
   - Testing for sensitive information in URL
   - Testing for padding oracle

10. **Business Logic** (WSTG-BUSL)
    - Testing business logic data validation
    - Testing ability to forge requests
    - Testing integrity checks
    - Testing for process timing
    - Testing number of times a function can be used limits
    - Testing for circumvention of workflows

11. **Client-Side Testing** (WSTG-CLNT)
    - Testing for DOM-based XSS
    - Testing for JavaScript execution
    - Testing for HTML injection
    - Testing for client-side URL redirect
    - Testing for CSS injection

---

## Testing Schedule

### Quarterly Penetration Tests

**Frequency:** Every 3 months
**Duration:** 2 weeks (10 business days)
**Team:** External security firm + Internal security team

**Q1 2026:** March 15-26
**Q2 2026:** June 15-26
**Q3 2026:** September 15-26
**Q4 2026:** December 15-26

### Ad-Hoc Testing

Trigger pen test when:
- **Major feature release** (e.g., new authentication method)
- **Critical vulnerability disclosure** (e.g., new OWASP Top 10)
- **Compliance audit requirement** (e.g., SOC 2 Type II renewal)
- **Incident response** (e.g., after security breach)

---

## Testing Tools

### Automated Scanning

1. **OWASP ZAP** (Zed Attack Proxy)
   - Free, open-source web application security scanner
   - Automated scan + manual testing features
   - API scanning capabilities

2. **Burp Suite Professional**
   - Industry-standard web vulnerability scanner
   - Intruder for fuzzing
   - Scanner for automated vulnerability detection

3. **SQLMap**
   - Automated SQL injection detection and exploitation
   - Database fingerprinting
   - Data extraction

4. **Nikto**
   - Web server scanner
   - Identifies outdated software versions
   - Detects dangerous files/programs

5. **Nmap**
   - Port scanning and service detection
   - OS fingerprinting
   - Network discovery

### Manual Testing Tools

1. **Postman**
   - API testing and manipulation
   - Request/response inspection
   - Authentication token management

2. **JWT.io**
   - JWT token decoding and analysis
   - Signature verification
   - Payload inspection

3. **Wireshark**
   - Network traffic analysis
   - Protocol inspection
   - TLS/SSL analysis

---

## Test Cases by Category

### 1. Authentication & Authorization (HIGH PRIORITY)

**Test Cases:**
- [ ] **Brute force protection**: Attempt 100+ failed logins
- [ ] **Password policy**: Test weak passwords (e.g., "password123")
- [ ] **Token expiration**: Verify JWT expires after 15 minutes
- [ ] **Refresh token rotation**: Ensure refresh tokens are single-use
- [ ] **Role-based access**: Attempt to access admin endpoints as regular user
- [ ] **Horizontal privilege escalation**: Access other user's data
- [ ] **Vertical privilege escalation**: Escalate from user to admin
- [ ] **Session fixation**: Reuse session tokens across accounts
- [ ] **CSRF protection**: Submit requests without CSRF tokens
- [ ] **OAuth token theft**: Intercept and reuse OAuth tokens

**Expected Results:**
- All failed login attempts logged
- Account lockout after 5 failed attempts
- Tokens expire as configured
- Authorization checks enforce role boundaries
- CSRF tokens validated on state-changing operations

---

### 2. Input Validation (CRITICAL PRIORITY)

**Test Cases:**
- [ ] **SQL injection**: Test `' OR '1'='1` in all input fields
- [ ] **XSS (Reflected)**: Inject `<script>alert('XSS')</script>`
- [ ] **XSS (Stored)**: Store malicious script in database fields
- [ ] **Path traversal**: Test `../../etc/passwd` in file paths
- [ ] **Command injection**: Test `; ls -la` in system commands
- [ ] **XML injection**: Test XXE payloads in XML parsers
- [ ] **JSON injection**: Test malformed JSON to break parser
- [ ] **Header injection**: Inject CRLF in HTTP headers
- [ ] **File upload validation**: Upload .php, .exe, .sh files
- [ ] **File size limits**: Upload 100MB files

**Expected Results:**
- All inputs properly sanitized
- Parameterized queries prevent SQL injection
- HTML entities escaped to prevent XSS
- File types validated (whitelist: PDF, DOCX, XLSX, PNG, JPG)
- File size limits enforced (<10MB)

---

### 3. Session Management (HIGH PRIORITY)

**Test Cases:**
- [ ] **Session timeout**: Verify idle timeout (30 minutes)
- [ ] **Secure cookies**: Check `Secure` and `HttpOnly` flags
- [ ] **SameSite attribute**: Verify `SameSite=Strict` on cookies
- [ ] **Session ID entropy**: Analyze randomness of session tokens
- [ ] **Token reuse**: Attempt to reuse expired tokens
- [ ] **Logout functionality**: Verify token invalidation on logout
- [ ] **Concurrent sessions**: Test multiple active sessions per user
- [ ] **Session hijacking**: Steal and reuse session cookies

**Expected Results:**
- Sessions expire after 30 minutes of inactivity
- Cookies set with `Secure; HttpOnly; SameSite=Strict`
- Logout invalidates all active tokens
- Session tokens have high entropy (256-bit)

---

### 4. API Security (CRITICAL PRIORITY)

**Test Cases:**
- [ ] **Rate limiting**: Send 1000 requests/minute
- [ ] **API authentication**: Access endpoints without tokens
- [ ] **Mass assignment**: Send unexpected fields in request body
- [ ] **BOLA (Broken Object Level Authorization)**: Access other user's resources by ID
- [ ] **Excessive data exposure**: Check for PII in API responses
- [ ] **Lack of resources & rate limiting**: Trigger resource exhaustion
- [ ] **Security misconfiguration**: Test default credentials, debug mode
- [ ] **Injection**: Test SQL, NoSQL, command injection in API parameters
- [ ] **Improper assets management**: Enumerate API versions and endpoints
- [ ] **Insufficient logging & monitoring**: Verify security events are logged

**Expected Results:**
- Rate limiting enforced (100 requests/minute per IP)
- Authentication required for all non-public endpoints
- Mass assignment blocked (whitelist approach)
- BOLA prevented (user ID from JWT, not request)
- Minimal data exposure (no PII in logs)

---

### 5. Data Encryption (HIGH PRIORITY)

**Test Cases:**
- [ ] **TLS version**: Verify TLS 1.2+ enforced
- [ ] **Weak ciphers**: Test for SSLv3, RC4, DES
- [ ] **Certificate validation**: Check for self-signed or expired certs
- [ ] **HSTS header**: Verify `Strict-Transport-Security` header
- [ ] **Data at rest**: Verify database encryption (Azure PostgreSQL)
- [ ] **Secrets management**: Check for hardcoded secrets in code
- [ ] **Password hashing**: Verify bcrypt with salt (cost factor 10)
- [ ] **Sensitive data in logs**: Grep logs for passwords, tokens, SSNs

**Expected Results:**
- TLS 1.2+ with strong ciphers only
- HSTS header with max-age=31536000
- Database encrypted at rest (Azure managed)
- Passwords hashed with bcrypt (cost 10)
- No secrets in code, logs, or error messages

---

### 6. File Upload Security (HIGH PRIORITY)

**Test Cases:**
- [ ] **Malicious file upload**: Upload PHP reverse shell
- [ ] **File type bypass**: Rename .php to .jpg
- [ ] **Double extension**: Upload file.php.jpg
- [ ] **MIME type validation**: Test Content-Type spoofing
- [ ] **Path traversal in filename**: Upload `../../etc/passwd`
- [ ] **ZIP bomb**: Upload compressed file that expands to 10GB
- [ ] **Polyglot files**: Upload file that's both valid JPG and PHP
- [ ] **Image-based XSS**: Embed XSS in EXIF metadata

**Expected Results:**
- Whitelist file extensions (PDF, DOCX, XLSX, PNG, JPG)
- Validate MIME type and file content (magic bytes)
- Sanitize filenames (remove path traversal characters)
- Scan files with antivirus (Azure Security Center)
- Store files with random UUIDs (not original filename)

---

### 7. Business Logic (MEDIUM PRIORITY)

**Test Cases:**
- [ ] **Negative pricing**: Book session with negative cost
- [ ] **Replay attacks**: Resubmit booking creation request
- [ ] **Race conditions**: Create duplicate bookings simultaneously
- [ ] **Workflow bypass**: Skip approval steps
- [ ] **Time manipulation**: Book sessions in the past
- [ ] **Quota bypass**: Exceed session limits (e.g., 12 sessions/year)
- [ ] **Referential integrity**: Delete account with active bookings

**Expected Results:**
- Business rules enforced server-side
- Idempotency keys prevent duplicate operations
- Database constraints prevent orphaned records
- Time validation rejects past dates
- Quota checks enforced consistently

---

## Reporting

### Vulnerability Severity

**CRITICAL** (CVSS 9.0-10.0)
- Remote code execution
- SQL injection with data access
- Authentication bypass
- Mass data exposure

**HIGH** (CVSS 7.0-8.9)
- XSS (Stored)
- CSRF on critical functions
- Privilege escalation
- Sensitive data exposure

**MEDIUM** (CVSS 4.0-6.9)
- XSS (Reflected)
- Information disclosure
- Weak cryptography
- Missing security headers

**LOW** (CVSS 0.1-3.9)
- Verbose error messages
- Missing rate limiting
- Weak password policy
- Outdated software versions

### Report Format

**Executive Summary (1 page)**
- Overall risk rating
- Key findings (3-5 critical/high issues)
- Business impact
- Remediation timeline

**Technical Findings (10-20 pages)**
- Vulnerability description
- Affected endpoints/systems
- CVSS score
- Proof-of-concept (PoC)
- Remediation steps
- References (CWE, OWASP)

**Appendix**
- Full test cases executed
- Tools used
- Raw scanner output
- Network diagrams

---

## Remediation

### Timeline

**CRITICAL:** 7 days
**HIGH:** 30 days
**MEDIUM:** 90 days
**LOW:** 180 days (or next release)

### Validation

After remediation:
1. Developer fixes vulnerability
2. Security team validates fix in UAT
3. Pen tester re-tests to confirm remediation
4. Vulnerability marked as "Closed"

---

## Compliance Mapping

### HIPAA Security Rule

**§ 164.308(a)(8) - Evaluation**
- Quarterly penetration testing satisfies "periodic technical and non-technical evaluation"

### SOC 2 Type II

**CC7.1 - Detection of Security Events**
- Penetration testing validates security monitoring controls

**CC9.2 - Risk Mitigation**
- Documented remediation of findings demonstrates risk treatment

---

## Pre-Test Checklist

Before each penetration test:

- [ ] **Scope defined** and approved by stakeholders
- [ ] **Rules of engagement** signed (no production access)
- [ ] **Contact list** prepared (security team, DevOps, on-call)
- [ ] **UAT environment** deployed and accessible
- [ ] **Baseline scan** completed (OWASP ZAP automated scan)
- [ ] **Backup taken** of UAT database (in case of data corruption)
- [ ] **Monitoring enabled** (Application Insights, Azure Security Center)
- [ ] **Legal approval** obtained (pen testing agreement)

---

## Post-Test Checklist

After each penetration test:

- [ ] **Report delivered** within 5 business days
- [ ] **Findings reviewed** with security team
- [ ] **Remediation plan** created with timelines
- [ ] **Tickets created** in Azure DevOps for each finding
- [ ] **Re-test scheduled** for critical/high findings
- [ ] **Lessons learned** documented
- [ ] **Compliance evidence** archived (SOC 2, HIPAA audit)

---

## Contact Information

**Security Team Lead**
Email: security@powervisioneap.com
Phone: +63-XXX-XXX-XXXX

**DevOps On-Call**
Email: devops@powervisioneap.com
Phone: +63-XXX-XXX-XXXX

**External Pen Testing Firm**
Company: [TBD - Select vendor]
Email: [TBD]
Phone: [TBD]

---

## Revision History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-02-12 | Security Team | Initial pen testing plan created |

---

**Next Review:** May 12, 2026 (Quarterly)
