# Task review verification — 3 November 2026 / 0.15.0

## Executed on the Ubuntu desktop candidate

- 115 Node tests passed: existing backend contracts plus local review routing, zero additional model calls, group-boundary/idle suppression, dismissal and relevant-change recovery, stale/Stop rejection, optional passive gaze and review-only ordering. Local review remains usable after a guidance failure; resetting the task clears its old error.
- Real headless Chrome exercised the production fixed reader/cue code on an invented form. Required/invalid/optional/radio/file cases, credential/value/file-name exclusion, unknown custom controls, ambiguous form scope, group exit, no dispatched form events, click-through cues, stale/changed targets, and explicit-only scrolling passed. The script reports 20 scenario checks.
- 32 Python unit tests passed. 25 actual GTK callback/render scenarios passed, including review-card reuse, locate/dismiss without completion, review speech identity, returning to the original step and the More-menu action. The minimal idle view remains 376 × 182 px; the synthetic review view is 376 × 393 px. These dimensions are layout evidence, not efficiency outcomes.
- The existing nine native keyboard scenarios passed with mocked recording/ASR. No microphone was opened in these checks.

The first staging run failed one pre-existing asset-route test because generated vision assets were absent from the temporary candidate; linking the already installed assets corrected the test setup. A browser-test assertion initially assumed scrollY=0 after its own focus call had scrolled the fixture. The test now explicitly establishes its starting scroll position. Both checks subsequently passed. A source review also found that owned task-cue insertion could increment the gaze layout revision; the observer now ignores its own overlays and an actual browser regression verifies this.

## Installed workflow

SAGE 0.15.0 was built as `host-runtime-cb2fffd8b3a9.mjs` and installed through the official Harness plugin manager on the Ubuntu desktop. The existing protocol 9, configured DeepSeek provider and speech adapters were preserved. Source and documents are not yet committed or pushed.

The installed Harness/Chrome walkthrough passed all six scenarios on an invented loopback form: exact local review request, fresh Locate without form writes/events, dismissal without completion, an edited-group reminder without untouched-group flooding, stale reminder removal after correction, and the entire review flow with the camera off. The successful final run began with real model guidance in `ready` state, completed with exit 0, and added **zero model calls for review**. Its explicit review took approximately **681 ms**. This is one engineering observation, not a latency benchmark or user-efficiency result.

A separate recovery run passed the same six review scenarios after initial guidance returned `MODEL_ERROR`; explicit review took about 388 ms, again with zero additional calls. The model failure is retained in the private evidence. A separate synthetic model request also returned ready guidance in about 1.5 seconds, and the final installed run succeeded with normal guidance; these observations do not establish that the earlier model error has been eliminated. The recovery run exposed a verification-script teardown leak from persistent fixture HTTP connections; the script now closes those connections and the final run exited normally.

Initial connection attempts could not validate the installed flow. Chrome later had no running process/listener while its old debugging marker remained. Reopening Chrome, regenerating the private attachment configuration and accepting its connection prompt restored the existing scoped carrier. A fixture-driver insertion initially assumed an explicit closing body tag that the fixture did not contain; fixing the test setup allowed the actual review checks to run. These failures are not counted as successful walkthroughs. Only invented fields were edited by the test driver; the SAGE reader/cue itself dispatched no form events and performed no save/submit action.

## Scope and limits

The checker is limited to supported native top-level forms and current cited material candidates. It does not establish arbitrary guide applicability, field-content correctness, successful uploads, server-side acceptance or readiness to submit. Unsupported/custom/embedded controls remain unknown. Filled, looked-at and dismissed are not completed states.

Gaze integration uses synthetic calibrated samples to test policy/transport guards. The 13 vision-component checks passed, including separate calibration/validation targets, viewport changes, no-face abstention and Stop. The installed-bridge browser smoke check also passed with actual pinned model initialization, missing-camera/synthetic-media mocks, cancellation before capture, release on both provider and Host Stop, blank-frame abstention, editable-value exclusion, overlay ownership and layout invalidation. It used an isolated headless browser and no physical camera. Build dependencies and upstream assets were restored from the existing locks; all 13 pinned upstream files passed their integrity checks.

At this camera-free checkpoint, live calibration was deferred at the user's request. The later [3 November live pilot](VISION_LIVE.md) records actual capture and three complete failed localization checks; those results supersede the earlier deferral and do not establish usable gaze accuracy. No human A/B/C study has been performed. Camera failure leaves page review, voice/text and task state usable. No raw camera/audio, user values, file names, API keys or private bridge data belong in this record.

## Reproduction

From the companion directory on the configured desktop, run `npm test`, `python3 -m unittest discover -s test -p '*_test.py'`, and the existing GTK/keyboard scripts. Set `SAGE_TEST_CHROMIUM` to a local Chrome executable and run `node scripts/check-review-browser.mjs`; it starts an isolated loopback fixture server and a temporary browser profile. It never attaches to personal tabs or calls a model. Generated logs/previews belong in ignored runtime storage.
