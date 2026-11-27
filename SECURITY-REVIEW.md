# Security Review

Review date: 2026-11-27

Scope: Read-only review of first-party backend and frontend code. No live exploitation or external service testing was performed.

## Findings

### Medium: Password reset does not revoke existing JWTs

- **Location:** `backend/controllers/authController.js` (password reset handler, lines 136-139); `backend/middleware/authMiddleware.js` (JWT verification)
- **Impact:** After a password reset, previously issued access tokens remain usable until they expire. The tokens are configured to expire after five days.
- **Recommendation:** Revoke existing sessions after a password reset, for example by tracking a per-user token version or password-change timestamp and checking it when authenticating requests.
