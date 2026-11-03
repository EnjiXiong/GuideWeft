# WebEyeTrack provider for SAGE

## 0.16.0: aggregate attention coverage

The current integrated path uses six reference positions to map the camera's
predictions into viewport coordinates, then explicitly starts aggregate recording.
It is separate from the legacy point-localization gate. The Host records bounded
time for content regions, combines it with supported form facts and displays an
on-demand heatmap through More → 关注热图. It cannot execute actions or call an LLM.
See [implementation verification](../aoi-companion/verification/ATTENTION_HEATMAP.md) and the [subsequent live region check](../aoi-companion/verification/ATTENTION_REGION_LIVE.md). Both captured conditions were left/right-only reviews; the intended all-reviewed control was not completed. Recorded gaze did not distinguish the reviewed sections from the skipped middle. The 0.16.1 safeguard suppresses gaze-only suggestions when no region has sustained recorded coverage, while preserving measured heat and ordinary page checks.

Earlier point-localization failures remain valid diagnostic records. They neither
validate nor rule out aggregate task utility. Physical camera movement is not
automatically detected; a changed camera setup needs a fresh position mapping.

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

In Harness, expand **Vision input** and choose **Open vision settings**. The companion's **关注辅助** button opens the same page. **设置与诊断 → 仅加载模型** initializes the real model and preprocessing without requesting a camera. The provider status appears in Harness and the whale; it does not change the active attention source.

**开启摄像头** requests video only. Missing/denied devices leave pointer mode usable. **停止**, ending the character, or closing the provider page invalidates the provider session. Camera tracks and the worker are released. A stale/disconnected client cannot restore an ended session. If a page becomes unreachable, a five-second heartbeat timeout restores pointer fallback; the provider releases its local resources on its failed heartbeat. A frozen browser cannot be assumed to obey a remote stop until its JavaScript resumes.

## Work-page region workflow

1. Start a task on an owned SAGE work page. Open 关注辅助 from the existing settings.
2. Choose 开启摄像头, then 设置位置 and follow the six reference positions on
   the work page. The affine fit checks numerical identifiability, not a point-error
   acceptance radius. This setup has no held-out accuracy claim.
3. Choose 开始记录 and continue the task naturally. Samples use the dedicated
   aggregate transport and do not replace pointer/manual guidance.
4. Use More → 关注热图 on the current work page for retrospective viewing.
   Closing it leaves the task untouched; Esc, toggling the menu item and expiry
   all remove the overlay. Camera capture can be stopped before viewing.
5. Stop capture or pause recording when desired. New camera sessions/setup and
   task reset clear aggregates. Stop alone retains this task's bounded region
   records. No raw face imagery or per-frame trace is persisted.

Background capture uses the existing bounded timer and frame/result ledger.
Scroll changes require fresh content geometry but retain matching region records;
document changes keep separate bounded records. Window size/zoom/position changes
invalidate the physical-geometry mapping. Camera motion/posture drift cannot be
inferred from browser geometry and still needs user-initiated setup.

The standalone point diagnostic and its original nine-fit/five-held-out gate
remain available for engineering analysis. That gate is not required by the
aggregate transport. Neither source can authorize a click or submission.
The [live region record](../aoi-companion/verification/ATTENTION_REGION_LIVE.md)
reports background throughput and failed region discrimination in one setup.
Earlier point-test measurements are retained as a separate diagnostic.

## Verification

```sh
npm test
npm run smoke:model
node scripts/diagnose-calibration.mjs
```

For the integrated browser checks, start `node scripts/vision-test-server.mjs` from the companion directory, then run from here:

```sh
SAGE_TEST_CHROMIUM=/path/to/chromium node scripts/browser-smoke.mjs \
  /absolute/path/to/aoi-companion/.runtime/vision-test-private.json
```

Alternatively, pass the installed companion's private `.runtime/bridge.json` while its provider is idle. Do not display or commit the marker. The check uses a temporary Chromium profile, synthetic video/no-device mocks and invented DOM content; it does not touch the signed-in browser or call an LLM. The camera-free checks cover source fallback, lifecycle, model loading, target ownership, editable-field exclusion and mapping logic. Synthetic target samples exercise the work-page calibration and transport path without measuring gaze accuracy.

See [the integration decision](../../docs/decisions/2026-10-28-vision-provider.md), [component/data assessment](VISION_REUSE_ASSESSMENT.md) and [evaluation plan](evaluation-plan.json). Public dataset evaluation, cross-condition robustness and user benefit remain open; completed live point and region development checks are linked below. No new neural-network training has been performed.


## 3 November input-contract audit

The desktop now uses `python-parity-v1-2026-11-03`: checked browser/Python
preprocessing corrections, per-frame result pairing, paint-acknowledged targets
and CSS-pixel target placement. No weights were trained. Four procedural input
cases match the Python geometry and eye patches (at most one uint8 level).
These checks do not establish human gaze accuracy. See
[the software audit](../aoi-companion/verification/VISION_INPUT_AUDIT.md) and
[the 18-reference survey](../../.knowledge/NOTES.md).

The ordinary Node tests include compressed procedural fixtures; they need neither
Python nor a camera. The optional reference generator and pinned Python source
blob IDs are in `scripts/generate-preprocessing-reference.py` and
`test/fixtures/preprocessing/python-reference-lock.json`. The generator checks
source integrity before using NumPy/OpenCV; keep its temporary environment and
upstream checkout outside Git.


The subsequent [corrected-input human check](../aoi-companion/verification/VISION_INPUT_LIVE.md)
completed all targets but failed localization (default radius 1593.3 CSS px versus
a 338.7 CSS px gate). This only failed the legacy point path. The 0.16.0 aggregate
path has software verification and a separate [content-level human check](../aoi-companion/verification/ATTENTION_REGION_LIVE.md), which did not distinguish reviewed from skipped regions. That result concerns aggregate task utility, not the old point gate.
