// Local UI guidance only. Server authentication and rate limits remain authoritative.
// Avoid automatic retries. A temporary wait is not proof of future availability.
export const SIGN_IN_WAIT_MS = 3 * 60 * 1000;
export const SIGN_IN_WAIT_MESSAGE = 'Sign-in is busy right now. Please wait a few minutes before trying again. If your class is starting, tell your tutor or teacher. You can contact SmartBridge support for help.';
export function isSignInRateLimited(error) {
  return error?.status === 429 || ['over_request_rate_limit','over_email_send_rate_limit','over_sms_send_rate_limit'].includes(error?.code);
}
export function createSignInAttemptGate(now = Date.now) {
  let pending = false;
  let waitUntil = 0;
  return {
    begin() {
      if (pending || now() < waitUntil) return false;
      pending = true;
      return true;
    },
    finish(error) {
      if (isSignInRateLimited(error)) waitUntil = Math.max(waitUntil, now() + SIGN_IN_WAIT_MS);
      pending = false;
      return waitUntil;
    }
  };
}
