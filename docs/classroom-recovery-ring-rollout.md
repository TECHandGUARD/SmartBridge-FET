# Classroom recovery and ringtone stage

Follows the booking-only release (#141); no retention cleanup or cron scheduling is included. The only proposed schema addition is the scoped ring authorization RPC. Do not automatically run the retention migration from original #138. The signed-in production preview shares the real Supabase project; no fixture bookings or accounts should be inserted there for tests.

## Verification
- Browser tests use synthetic learner and tutor accounts, fixture REST responses, and existing admission rules; no production data or payments.
- A real offline browser Web Audio engine renders the three production tone definitions and checks sound waveforms, not device speaker output. The fixture tests separately check scheduled authorization, visibility, disabled media capture, re-arming after reload, and one reminder per slot.
- After the user opts in, a normal trusted gesture silently re-arms sound if a reload or browser suspension disabled the AudioContext. Visual reminders still work when sound is not available. Do not claim locked-screen, background app or push notifications.
- Test actual iPhone Safari and Android audio/settings plus two-network media on an isolated environment before publishing this stage. The existing hosted PR preview is not an isolated database.
- Apply only the ring RPC after exact version/history and permission verification. Defer the independently reviewable expiry maintenance, and leave learner/booking records unchanged. No paid test infrastructure required or authorized.

## Missed or silent reminder
The learner's persistent route is Bookings; the tutor's is Tutor Hub → Booking Requests. In both paths, the in-app classroom is offered only during the shared SAST access window and opens in the same tab, into the lobby. The classroom back link returns to the correct role-specific bookings page. External meeting links remain separate. In isolated browser fixtures, test the early and closed states, suspend sound after opt-in, let the 15-second toast disappear, then activate the persistent link with the keyboard without opening media. Physical VoiceOver, phone audio and cross-network acceptance remain separate outstanding tests.

## Physical-device volume feedback
Initial actual iPhone test inside ChatGPT reported silence. After browser retry, all three synthesizer previews were heard but quiet. A private standalone test with selectable volume confirmed all three previews heard clearly at Extra clear (.55); timed audible confirmation remains outstanding. App candidate offers Medium (.20), High (.40 default) and Extra clear (.55), saves the chosen volume per signed-in account/browser, and uses it for both preview and scheduled ring. Retain opt-in and visible-tab controls. Chromium verifies finite, non-clipping waveforms at all nine tone/volume combinations, increasing RMS, and saved/used volume. This does not prove OS silent mode, locked-screen or independent networks.
