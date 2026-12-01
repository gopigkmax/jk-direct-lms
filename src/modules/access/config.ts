/**
 * Admission mode — HOW a person gets a mirror row, and therefore access.
 *
 * This is a CODE constant, not an env var, on purpose: it defines the app's
 * security posture, and changing "who can get in at all" should require a PR and
 * a deploy, not a config toggle that can silently drift between staging and prod.
 *
 *  - 'invite'  Only a super admin can create a row. Deny-by-default. (Template
 *              default — the safe choice for internal tools.)
 *  - 'domain'  A first sign-in from an ALLOWED_EMAIL_DOMAINS domain auto-creates
 *              a `member` row. Layer this on when a Workspace domain is the gate
 *              (e.g. ARPO's @arpo.in). Requires the domain allowlist to be set;
 *              an empty domain list makes this admit nobody, by design.
 *
 * The SUPER_ADMIN_EMAILS floor is independent of this and always applies.
 */
export type AdmissionMode = 'invite' | 'domain'

export const ADMISSION_MODE: AdmissionMode = 'invite'
