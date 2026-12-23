# Learner booking to virtual classroom: mobile readiness

Scope: the learner's authenticated **Bookings** page and the handoff into SmartBridge Live. This is an isolated branch from the current main baseline; the paused quiz work is not included.

## What changed

- Confirmed bookings show when the classroom opens in SAST, then offer a same-tab **Join classroom** link. Before opening, after closing, or before paid funding is verified, the card explains why the action is unavailable. The display mirrors the existing server window (20 minutes before the start to 30 minutes after the end), including legacy South African booking times. The classroom still checks the authenticated learner/tutor and booking on the server; this is not an access change.
- Free introductions show meaningful pending, proposed and confirmed states. The learner can recover a request after a temporary failure without losing the booking request ID. Existing bookings can still load when only the tutor directory fails. A first-load booking failure is not shown as an empty account.
- The learner's date and time controls have labels; South African date boundaries determine the minimum future booking date regardless of the phone's timezone. The classroom action meets a 44 CSS pixel height on tested phone layouts.

## Checks

- `npm run test:e2e:booking-classroom` uses Chromium phone emulation and synthetic REST responses for booking creation, tutor proposal and sign-in. It covers a failed initial load, retry, stable request ID, free introduction with zero calls to payment services, accepting the tutor's new time, time-gated same-tab classroom access, a directory outage and closing after the window. It does not exercise the hosted booking service.
- `npm run test:e2e:payments` checks checkout recovery using synthetic responses. No payment gateway was contacted or real booking placed.
- `CLASSROOM_LAYOUT_ONLY=1 npm run test:e2e:live` checks the classroom layout and authenticated entry with fixture accounts. `npm run test:e2e:live` also checks real browser media using synthetic camera/microphone input; licensed/provider TURN validation requires an independently approved test environment.

## Staged rollout

This first release includes only booking guidance, retry and same-tab handoff. It does not change the LiveClassroom component, media, relay, RLS, or database migrations. The existing signed-in classroom checks still enforce admission. Re-run the booking fixtures and existing application checks before release. The separate classroom recovery, scheduled tones and retention changes remain on PR #138, where physical phone and isolated cross-network testing is still outstanding. No real bookings or payments are used.

## Classroom recovery and scheduled ring candidate (not deployed)

PR #138 is being reconciled with the latest booking, directory and finance controls. Preserve profile-ID booking, Yoco payout/refund approval, and the server admission check. Physical timed-ring and actual-device tutor-to-learner calls on isolated networks remain required. Browser fixture or synthetic audio success is not a substitute. Neither a live charge nor a live booking is needed.
