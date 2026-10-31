# WebEyeTrack provider for SAGE

This source package builds the browser component installed with SAGE 0.7.0. It reuses the pinned WebEyeTrack checkpoint and MediaPipe preprocessing. Pointer simulation remains the default. A camera is not needed to load the model or run the software checks.

## Build and install

With Node.js 22+ and Python 3, from this directory:

```sh
npm ci --ignore-scripts --no-fund --no-audit
npm run fetch:upstream
npm run build:plugin
```

The last command writes the compiled page, worker, WASM and model files to the companion's generated `vision-assets/` directory. Then build and install the companion through the [official Harness workflow](../aoi-companion/README.md). Model assets are included in the installed plugin but ignored by Git; source locks and the fetch/build scripts remain reproducible.

`upstream-lock.json` pins WebEyeTrack commit `75fbd2f5f784f2eb3a39675a8dcbf1b01c697f1c` and the expected Git blob hashes of 13 downloaded files. The fetch step checks size and content and writes a SHA-256 inventory. npm versions are locked. The build retains the upstream MIT license, replaces CDN model/WASM URLs with local URLs, uses the CPU face delegate, and bundles the classic worker required by this MediaPipe version. It bypasses the upstream auto-starting webcam proxy and global click training.

For standalone development, `npm run build` and `npm start` retain the camera lab at localhost port 8767; work-page controls are disabled there. Use `build:plugin` again before installing or testing the integrated page.

## Camera-free use

In Harness, expand **Vision input** and choose **Open vision settings**. The whale's **视觉输入** button opens the same page. **Load models only** initializes the real model and preprocessing without requesting a camera. The provider status appears in Harness and the whale; it does not change the active attention source.

**Start camera** requests video only. Missing/denied devices leave pointer mode usable. **Stop vision**, ending the character, or closing the provider page invalidates the provider session. Camera tracks and the worker are released. A stale/disconnected client cannot restore an ended session. If a page becomes unreachable, a five-second heartbeat timeout restores pointer fallback; the provider releases its local resources on its failed heartbeat. A frozen browser cannot be assumed to obey a remote stop until its JavaScript resumes.

## Work-page gaze workflow (live accuracy pending)

1. Open the target through SAGE's **工作浏览器** so it belongs to the existing scoped Chrome carrier. Ordinary personal tabs are not adopted.
2. Start the camera in the vision page. Select **Calibrate SAGE work page**, then return to that work tab.
3. Look at each green dot. Nine targets collect samples for an affine mapping; five different targets validate it. Targets advance after a settling interval and at least four valid samples, or abort when samples are insufficient. Only a temporary, noninteractive overlay is inserted; no business field is changed and no click/input/change event is dispatched. Each overlay expires within 12 seconds and has an owner to prevent old cleanup from removing a new target.
4. If the provisional check passes, return to the vision page and explicitly choose **Use gaze for work page**. Model loading and calibration alone never select gaze.
5. Return to the work tab. The provider sends only calibrated CSS coordinates and session metadata to the authenticated local bridge. The bridge binds them to a fresh owned-tab lease, page/window geometry and layout version, re-reads the visible DOM, excludes editable values, and requires stable dwell and an unambiguous uncertainty margin. No model tool can inject a script or authorize browser actions through this route.
6. Select **Use pointer input / 鼠标模式** or stop vision whenever needed. Pointer observation resumes after invalid/expired gaze. Completed replies survive source loss. Explicit manual selection, pause and execution take priority.

During work-page calibration, ready state and enabled gaze, capture is intentionally allowed to continue while the provider tab is in the background. A bounded timer replaces foreground-only animation callbacks. Actual background frame rate and latency must be measured with a camera. The separate **Calibrate this page** mode still stops when hidden, and its mapping is never accepted as work-page calibration. Navigation, window/zoom changes or a changed content viewport require a fresh work-page mapping. A physical camera move or posture drift may require manual recalibration even if browser geometry is unchanged.

The validation gate is provisional: five held-out targets with p90 error at most 12% of the viewport diagonal. This is not a calibrated probability or a demonstrated product requirement. Gaze samples cannot trigger automatic LLM responses in 0.7.0; explicit guidance uses the existing DeepSeek path. Existing pointer-driven automatic guidance remains available. Camera frames and eye patches stay in the provider browser; they are never sent to DeepSeek. Page text used for an explicit guidance request follows SAGE's existing API data boundary.

## Verification

```sh
npm test
npm run smoke:model
```

For the integrated browser checks, start `node scripts/vision-test-server.mjs` from the companion directory, then run from here:

```sh
SAGE_TEST_CHROMIUM=/path/to/chromium node scripts/browser-smoke.mjs \
  /absolute/path/to/aoi-companion/.runtime/vision-test-private.json
```

Alternatively, pass the installed companion's private `.runtime/bridge.json` while its provider is idle. Do not display or commit the marker. The check uses a temporary Chromium profile, synthetic video/no-device mocks and invented DOM content; it does not touch the signed-in browser or call an LLM. The camera-free checks cover source fallback, lifecycle, model loading, target ownership, editable-field exclusion and mapping logic. Synthetic target samples exercise the work-page calibration and transport path without measuring gaze accuracy.

See [the integration decision](../../docs/decisions/2026-10-28-vision-provider.md), [component/data assessment](VISION_REUSE_ASSESSMENT.md) and [evaluation plan](evaluation-plan.json). Public dataset evaluation, live held-out accuracy, cross-condition robustness and user benefit remain open. No new neural-network training has been performed.
