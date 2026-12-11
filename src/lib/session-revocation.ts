/**
 * Session revocation after a password change.
 *
 * Sessions are JWTs, so nothing on the server can reach into an already issued
 * token. Instead the token carries the `passwordChangedAt` value it was issued
 * against, and every refresh compares it with the database. A password change
 * bumps the database value, which makes every older token stale.
 *
 * Only a strictly newer database value invalidates a session: the token minted
 * by the sign-in that follows the change already carries the new value, so a
 * legitimate re-login (including one after an admin reset the password) keeps
 * working.
 */

/** Normalise a Prisma DateTime / Date / ISO string / null into epoch millis. */
export function passwordChangedAtToEpoch(
  value: Date | string | number | null | undefined
): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0;
  }
  if (value instanceof Date) {
    const time = value.getTime();
    return Number.isFinite(time) ? time : 0;
  }
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * True when the password was changed after this session's token was issued, in
 * which case the session must be dropped.
 */
export function isSessionStale(
  tokenPasswordChangedAt: Date | string | number | null | undefined,
  currentPasswordChangedAt: Date | string | number | null | undefined
): boolean {
  return (
    passwordChangedAtToEpoch(currentPasswordChangedAt) >
    passwordChangedAtToEpoch(tokenPasswordChangedAt)
  );
}
