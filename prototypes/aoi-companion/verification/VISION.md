# WebEyeTrack integration verification — 28 October 2026

SAGE 0.7.0, bridge protocol 8, installed through the official Harness plugin manager on the Ubuntu desktop. Harness remains 0.2.1-rc.3 with the existing DeepSeek configuration. No physical camera or eye tracker was used.

## Executed checks

| Check | Observed result | Scope |
|---|---|---|
| Companion suite | 62 tests passed on the desktop | Existing guidance/execution contracts plus provider expiry, fallback, source priority, quality/geometry gates, cancellation, retained explicit gaze referents and authenticated routes |
| Vision component suite | 13 tests passed on the desktop | Mapping math, invalid samples, disjoint calibration/validation targets and a complete work-page calibration/transport run with synthetic target samples |
| Host and native build checks | Host generation `host-runtime-cce4ed790a1f.mjs`; Python compilation passed | Official runtime imports remain external; no second Cordis runtime |
| Installed package verification | Version 0.7.0; Host, Client, native source and all 12 generated vision assets matched source bytes | 15 installed artifacts checked; initial stale local-file cache was corrected through official remove/re-add |
| Real browser model initialization | WebEyeTrack initialized with the WebGL gaze backend and CPU face delegate from local assets | Model-only loading requested no camera |
| Missing-device and active-media lifecycle | Missing-device mock returned the intended status; synthetic video tracks ended on both page Stop and SAGE-side Stop | Temporary isolated Chrome profile; no real camera requested |
| Startup cancellation | Stop during bridge/model startup prevented a late camera request | Tested against the installed Harness bridge |
| No-face preprocessing | Real MediaPipe processing of a blank image returned no usable face | Placeholder center coordinates were not accepted as attention |
| DOM region path | Fixed reader returned the synthetic visible region, abstained across its uncertainty boundary, and excluded an ordinary input's value | Real isolated Chrome DOM; invented content only |
| Calibration overlays | Owned overlays appeared and cleared; stale cleanup could not remove a newer target; ordinary layout changes incremented the revision | No business control was clicked or filled |
| Native controls | Vision input, pointer mode and Stop vision rendered; the protocol-8 state-update callback refreshed the native widgets | Owned GTK window only; surrounding desktop was not captured |
| Configured DeepSeek regression | One synthetic pointer-evidence request completed through `deepseek-flash`; the 66-character reply remained after vision Stop and pointer clear | No browser action or private portal content; the empty initial session/settings were restored |

The final provider checks ran through the installed SAGE bridge on the desktop. The browser test uses a separate temporary profile and mocks camera absence or a canvas video stream. The fixed DOM reader and target overlays were tested in that isolated browser. The already signed-in Chrome connection was not exercised in this verification pass; it remains configured through the existing scoped carrier. No internal form was read, filled, saved or submitted.

## Boundaries

The software implements work-tab calibration, explicit gaze activation, background capture during that workflow, fresh page/geometry/layout leases, conservative DOM region mapping and pointer fallback. The provider does not repeatedly stamp an unchanged video frame as a new gaze observation. Gaze samples cannot start automatic LLM calls or authorize operations. An explicit gaze question retains its captured referent after source loss; pause, End and goal corrections still cancel it.

Live face/eye preprocessing quality, background video throughput, calibration usability, actual gaze error, cross-person/background robustness and application benefit have not been measured. The five-target error gate is a provisional engineering rule, not a calibrated probability or a user-study result. Synthetic samples verify plumbing and rejection behavior, not gaze accuracy. No new model training or personal training-data collection was performed.

## Reproduction

Follow the [vision provider README](../../vision-lab/README.md). Build the provider assets before the Host/package install. For camera-free browser checks, run its `scripts/browser-smoke.mjs` against either the isolated test bridge or an idle installed bridge's private marker. That marker contains a per-run loopback capability and must not be printed, copied to Git or shared in issues.

Raw synthetic diagnostics and UI captures remain in ignored runtime/artifact directories. Default state after verification is pointer preference, camera off and no running web task. The API credential was neither copied into the project nor uploaded.
