# Classroom recovery and ringtone stage

Follows the booking-only release (#141); no retention cleanup or cron scheduling is included. The only proposed schema addition is the scoped ring authorization RPC. Do not automatically run the retention migration from original #138. The signed-in production preview shares the real Supabase project; no fixture bookings or accounts should be inserted there for tests.

## Verification
- Browser tests use synthetic learner and tutor accounts, fixture REST responses, and existing admission rules; no production data or payments.
- A real offline browser Web Audio engine renders the three production tone definitions and checks sound waveforms, not device speaker output. The fixture tests separately check scheduled authorization, visibility, disabled media capture, re-arming after reload, and one reminder per slot.
- After the user opts in, a normal trusted gesture silently re-arms sound if a reload or browser suspension disabled the AudioContext. Visual reminders still work when sound is not available. Do not claim locked-screen, background app or push notifications.
- Test actual iPhone Safari and Android audio/settings plus two-network media on an isolated environment before publishing this stage. The existing hosted PR preview is not an isolated database.
- Apply only the ring RPC after exact version/history and permission verification. Defer the independently reviewable expiry maintenance, and leave learner/booking records unchanged. No paid test infrastructure required or authorized.
