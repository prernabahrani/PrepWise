/**
 * Permissions for Practice Sessions.
 *
 * NOTE: Unlike Hume voice interviews or resume analysis, Practice Sessions
 * are deliberately NOT gated by Clerk subscription plans.
 * All authenticated users have full access to timed practice sessions.
 */

export function canCreatePracticeSession(): boolean {
  return true
}

export function userOwnsSession(
  sessionUserId: string,
  currentUserId: string
): boolean {
  return sessionUserId === currentUserId
}
