# SmartBridge Live: three-year classroom operating plan

This plan preserves the learner booking and classroom workflow without assuming that any vendor, quota or browser behaviour stays the same. Three years is a maintenance horizon, not a promise of free or uninterrupted service.

## Current boundaries

- SmartBridge owns booking, access controls, signaling, slides and call UX. The one-to-one classroom uses browser WebRTC. Tutor-provided Zoom or Teams links are a separate, existing choice, not an automatic public fallback.
- Direct connections are preferred. The repository has an authenticated [TURN relay design](../ops/aws-call-relay/README.md); it must be configured and approved per environment. Relay usage can cost money. Do not provision, invoke a paid relay or publish a preview with production credentials during an R0 check.
- The server requires a confirmed, funded/free booking and admits only its tutor and learner within the existing time window. Parent booking access is not classroom admission. Browser retries are not a bypass.
- No recording. Classroom messages and shared slides are sent through the call's data channels and are not saved as lesson transcripts. Do not add recording, persistent chat, or learner prompt capture as part of diagnostics.
- Booking and payment must remain useful when media is unavailable. The learner can retry, use lower-data modes or return to their booking. Audio and slides reduces video data; it cannot fix a network that blocks all WebRTC.

## Recovery and troubleshooting

| What the learner sees | What support checks |
| --- | --- |
| Booking check interrupted | Check gateway/connectivity health. Retry the booking check; do not tell the learner to make another booking. |
| Access denied / session not ready | Check status, payment verification and SAST start/end window. Keep the participant check on the server. |
| Permission blocked or waiting | Check device/browser permissions. Cancel joining to return to the lobby. Try watch-and-listen if no device access is desired. |
| Offline or call taking longer | Distinguish the booking from the connection. Rejoin, or use audio and slides on a slow connection. If direct calls repeatedly fail on a network, validate an approved relay on a preview instead of making the learner pay for another session. |

Record **stage, error category, browser family, direct-or-relay route and outcome** from synthetic checks or support sessions. Do not collect, log or export media, chat, student names, raw signaling payloads, IP candidates, credentials or tokens to diagnose failures. This branch adds recovery UX and reproducible synthetic checks, not new learner analytics.

## Keep transient signaling small

The expiry policy has always hidden stale classroom signals. The candidate migration adds bounded deletion of **expired classroom signals only**, using the expiry index. It installs a named five-minute job only when the database already has `pg_cron`; if not, it prints a notice and the operator must explicitly arrange maintenance before rollout. The job has a 1,000-row batch, so its theoretical maximum is 12,000 rows/hour; this is a throughput ceiling, not a load target. It does not delete bookings, assessments or learner records. No migration was applied to production in this work.

On the approved staging or production database, an authorised operator can check **counts only**:

```sql
select count(*) as expired_count, min(expires_at) as oldest_expired
from public.classroom_signals where expires_at <= now();
```

Check that the job appears once and succeeds across two intervals. Alert an operator if expiry backlog repeatedly grows or its oldest row exceeds 30 minutes. Inspect job availability and batch duration first; don't remove the expiry filter or purge the whole table. The operator can disable only `smartbridge-live-expired-signals` with the existing scheduler if it causes contention. Deletion of already-expired signals is not reversible; approve retention and test with synthetic data before enabling it in production.

## Acceptance gates before a release

1. Run the booking-to-lobby and recovery checks in CI, build the app, and run the local SQL lifecycle tests. The browser fixture covers denied/failed booking checks, camera prompt cancellation, offline recovery and listen-only switching, using synthetic accounts.
2. On an isolated hosted preview, test a physical iPhone on Safari plus a tutor on a different network. Repeat on Android Chrome. Verify two-way audio and video, muted rejoin, lower-data slides, classroom control sizing, and a Wi-Fi/mobile change. Include tutor-first and learner-first entry.
3. Verify scope and privacy: unbooked and expired accounts denied, no access after failed revalidation, no recording, no device tracks left running, and no duplicate booking/payment from retries.
4. If changing relay configuration, measure direct and relay independently with dedicated credentials and a spend ceiling. Define how to turn off the new configuration and return to the previous working app before rollout. Do not weaken booking access to work around connectivity.
5. Only then review deployment scope, database maintenance and a small rollout with the owner. A locally offered media call is not proof that audio/video works over real networks.

## Maintenance rhythm and scale decisions

- **Every release:** run the local CI cases on the exact candidate and repeat one physical call when changing auth, mobile UX, WebRTC config, relay or the booking schema. Record the commit and result. Keep the quiz provider separate from the calling path.
- **Monthly once in use:** review join-to-lobby versus join-to-audible-call success, time to usable audio, recovery rate, signaling backlog, relay usage and incidents. Split browser and network categories. Start with operating targets for the pilot, then set thresholds from measured weeks of use rather than inventing production performance.
- **Quarterly:** assign an owner to update supported browsers/dependencies, practise rollback, sample two physical networks, recheck vendor plan terms and projected relay/data costs, and review learner privacy and safeguarding. Keep a simple changelog and revisit the test matrix after each regression.
- **Only scale with evidence:** keep one-to-one peer calls while they meet the measured quality and cost targets. Consider an SFU only if direct/relay call quality, observed bandwidth or an approved group requirement warrants it. The booking ID, authorisation contract and slide data model should not depend on a specific media provider. Trial a candidate transport in isolation, compare reliability and full operating cost, and keep a rollback path.

## In-app start ring

Learners and verified tutors can enable **Classroom ring**, choose First Bell, Bridge Pulse or Study Chime, and preview the tone. They can turn it off at any time. Settings and recent delivered markers live in the browser, per account; no email, push registration, paid scheduler or background reminder is enabled by this feature.

The visible tab checks upcoming confirmed bookings for the signed-in participant. The device wakes the timer, but the server must independently confirm that it is the booked participant, that classroom admission is valid and that the scheduled start is within the last 90 seconds before a ring can play. A single short tone accompanies a visual prompt; **Join classroom** opens only the lobby. Meeting pages, cancelled/pending/unpaid bookings, outside participants and external meeting links do not ring. If the browser doesn't permit sound after reloading, the visual reminder still works; previewing a tone again can enable sound. On supported browsers, a cross-tab lock and local marker suppress repeats on the same browser; on other browsers suppression is best effort. A phone that is locked, offline, on another tab, or has closed SmartBridge is not promised a ring. A new server-side migration supplies only the timing and permission check and is not active in production until approved.

Repeat actual sound, duplicate-tab behaviour, visibility changes and the join action on physical Safari and Android as part of preview acceptance. Run `npm run test:e2e:classroom-rings` for the learner/tutor synthetic timing check. It stubs device audio so it can validate schedule, tone selection, and no microphone/camera request without asserting actual speaker output.

### Local media acceptance limit

A second R0 diagnostic used an authenticated, loopback-only TURN fixture and synthetic test accounts. The local browser still did not reach a connected media state before timeout. No hosted relay, payment service or production account was contacted. Treat this as an inconclusive local network test, not evidence of a production defect or a real audio/video pass. The fixture credentials were disposed of after the run; don't reuse its setup as hosted relay configuration.
