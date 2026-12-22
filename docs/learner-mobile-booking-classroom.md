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

Before release, repeat on a physical iPhone, with isolated hosted test accounts, including tutor-to-learner audio and video across different networks, permissions, relay and reconnect. Nothing here modifies production or authorizes a live booking or charge.

## First isolated results

The phone-sized booking-to-lobby check passed at 320 and 390 CSS pixels. The local database test executed the existing classroom access function against synthetic bookings and matched the client display for payment and time-window cases. The payment recovery fixture and fixture-configured build also passed.

The full local media run did not establish audio/video. The two browsers exchanged an offer and answer, but the local-only diagnostic did not gather media connection candidates before timeout. This result does not diagnose a production failure or pass the media gate. The branch does not change relay, media or payment services.

The classroom layout-only run passed, including the 320/390 px checks and denial of the room to an unbooked fixture account.
