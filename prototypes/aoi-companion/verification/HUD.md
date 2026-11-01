# SAGE 0.10.0 task HUD verification

Date: 1 November 2026. Release following the published 0.9.0
checkpoint. These are software and synthetic GTK checks, not a usability study.

## Native behavior and rendering

`python3 test/hud_state_test.py` passes 11 presentation/geometry checks. The
isolated `scripts/check-hud-native.py` exercises the actual GTK component with
invented task state and intercepted bridge commands:

- Link and form-field targets dispatch Open and Locate respectively, using the
  current step ID. Completion remains a separate explicit user-confirmed action.
- Collapse/expand retains an edited draft. Stop is available while collapsed and
  cancels both speech and task work. Audio-only Stop does not dispatch task Stop.
- Clarification replaces the old step controls and expands when first received.
  Exact operation approval also remains visible and retains Stop.
- Late ASR cannot overwrite a changed draft. Edits made while Send is in flight
  survive the old request's success callback. Paused Send dispatches nothing.
  Losing composer focus while recording retains the compose hold, including
  when the card is collapsed, so automatic page refresh cannot interrupt it.
- Stopped tasks expose a fresh-guidance action instead of old navigation or
  completion controls. Secondary actions are available in More.
- Long instructions scroll while the composer and header remain outside the
  scroll area. Synthetic sample sizes: idle strip 320 × 89, active strip
  329 × 89, field-step card 376 × 522, long/approval states at most 376 × 579.

The desktop was locked. The checker allocates and draws the real GTK widget tree
to an in-memory Cairo surface, without reading screen pixels or unlocking the
session. This avoids stale compositor frames. The first render exposed a content
height issue; the scroll minimum now follows visible content within a bounded
maximum. An attempted OffscreenWindow render was replaced because GTK3 popovers
require a native window. The final checker has no GTK criticals/warnings.

Reproduce on the supported GTK desktop, with the same optional project-local
`SAGE_GI_CAIRO_PATH` as the application:

```sh
python3 test/hud_state_test.py
python3 scripts/check-hud-native.py --output /private/review/hud
```

The checker does not call a model, open pages, start recording or play audio.
Its command interceptions are UI verification, not an installed-backend test.

## Regression and installed checks

- All 81 Node tests and 16 Python checks (11 HUD + 5 speech-audio) pass on the
  desktop. Python compilation, Host build and `git diff --check` pass.
- The 0.10.0 package contains 107 files. Its file list includes the new HUD helper,
  checker and verification document; it contains no runtime/cache/private paths.
  The build now takes the version from `package.json` instead of resetting it to
  the previous release.
- Installed through the official `dsh plugin` remove/add flow, then restarted the
  owned Harness. Installed native files match source bytes; the running bridge
  exposes `taskFlow.stopped` with protocol 9. Host generation:
  `host-runtime-cd63ca4d5afc.mjs`.
- A real configured-model check on the invented local portal passed task start,
  ordinary-link opening, continued field guidance and target rectangle display.
  Form writes: zero. The original private Chrome attachment configuration was
  restored after the test. No real user/institutional forms were used.
- The final native-only focus correction passed the 14 native behavior checks
  and was installed through the same official flow. The final UI is running,
  collapsed, polling the bridge, with a fresh empty task session, recording off
  and TTS idle. No new native diagnostic errors were emitted. Earlier synthetic
  task state was cleared by this owned-instance reload.

## Scope

Position persistence contains only window coordinates in ignored `.runtime`
storage. Dragging never changes the authorized browser/task binding. The
`taskFlow.stopped` state addition exposes existing cancellation state without
changing the bridge's action protocol or browser authority.

Real dragging, microphone/speaker quality and human task efficiency still need
an interactive review. Per the user's instruction, real voice testing waits
until the microphone is connected. The 0.10.0 source and verification documents are published together; private
runtime state and synthetic render PNGs are excluded from the commit.
