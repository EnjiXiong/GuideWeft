# Retrospective attention coverage and task completion — 3 November 2026

## Product decision

The user clarified that Vision/gaze is a secondary aid to efficient task completion:
accumulate attention over meaningful content regions, make a retrospective heatmap
available when useful, and combine region coverage with observed filling/completion
evidence. Pixel-perfect pointing, frame-by-frame fixation attribution and inferred
understanding are not product requirements. This decision supersedes conflicting
acceptance criteria and next-work priorities in earlier gaze reports.

Coverage concerns task-relevant content, not every screen pixel or unrelated page
element. Enough measured coverage together with supported completion evidence
should produce no additional interruption. The heatmap is an estimate of accumulated
attention; it is not proof that every word was read or that an answer is correct.

## What the old gate means

The existing point-localization implementation accepts a validation radius no
greater than 12% of the viewport diagonal: 338.67 CSS px at 2494 × 1321. Its
`chooseRegion` function requires the entire error circle to fit inside exactly one
AOI. These are provisional engineering rules for conservative per-sample region
attribution, not a validated product-utility criterion or one-pixel requirement.

The corrected-input trial failed those rules; its numeric results remain unchanged.
It did not evaluate a retrospective heatmap or heatmap-plus-form review. That use
case is unmeasured, not proven unusable. A large point error can move evidence
between content sections: a distance of 1,000 CSS px is about 40% of this viewport's
width, although it need not be a horizontal displacement. Relevance depends on
region size, separation and accumulated coverage, so point distance alone neither
accepts nor rejects the proposed auxiliary use.

Keep confirmed preprocessing/timing fixes and historical diagnostics. Do not
retroactively mark failed point tests as passed. Do not simply relax the existing
point gate or enable its action-target attribution. Develop the aggregate review
path separately; passing the old dot gate is not its prerequisite.

## Evidence and behavior

| Page/completion evidence | Attention evidence | Response |
| --- | --- | --- |
| Supported requirements are satisfied | Sufficient region coverage | Stay quiet; the optional heatmap can show accumulated coverage. This does not authorize submission. |
| A required field is empty, attachment absent or supported validation error present | Any | Remind about the concrete task problem, regardless of gaze. |
| Content is filled or an unresolved review candidate exists | Low coverage from usable measurements | At most a low-priority review suggestion at a suitable review point; not a missing-field error or required acknowledgement. |
| Any | Missing/unusable measurements, unexposed content or invalid content mapping | Mark coverage unknown or not exposed; retain ordinary page checks without blocking. |
| Item is irrelevant, resolved or a suggestion was dismissed | Any | Suppress stale/repeated prompts; do not create a new obligation merely because of gaze. |

Field presence, selected file, upload success and semantic correctness remain
distinct facts. A heatmap may complement supported facts but cannot replace them.

## Aggregate implementation contract

- Bind accumulated evidence to task, page/document, content-region identity and
  exposure. Reacquire geometry after scrolling, resizing or zooming; do not merge
  unrelated tabs, replaced content or different sections at the same screen position.
- Accumulate bounded time-weighted samples. Preserve frame freshness and pairing
  checks; missing intervals do not add dwell. Measurement availability and
  localization usefulness are separate properties.
- Separate heatmap smoothing, region tolerance and model uncertainty. A display
  kernel may spread attention visually, but its tails must not automatically mark
  multiple never-viewed regions as covered. Do not inflate blur until every task
  passes or present normalized intensity as a probability of reading.
- Declare region-coverage/dwell thresholds and any spatial tolerance using simple
  development scenarios with deliberately skipped regions, then freeze them for
  separate evaluation. No new universal pixel threshold is claimed here.
- Keep the UI minimal: retrospective/on-demand heatmap and existing concise
  text, optional short speech and highlighting. No permanent gaze dot, compulsory
  dashboard, look-then-speak gesture or required acknowledgement.
- Keep camera control explicit. Prefer transient local aggregates without images;
  private participant traces are not published. The last trial saved aggregates,
  not per-frame gaze, so it cannot be reconstructed into a genuine past heatmap.

## Practical acceptance and next work

First implement and verify content mapping, accumulation, joint evidence policy,
and optional heatmap display with synthetic records, including scroll changes,
missing data and skipped-region negative controls. This verifies software behavior,
not human gaze usefulness.

Then use a small content-level task check: review/fill selected sections while
deliberately skipping another, plus a condition covering all applicable sections.
Assess region coverage, false coverage of skipped sections, missed coverage of
attended sections, and actual reminders. No repeated unchanged 9+5 green-dot run
is required merely to satisfy the old point criterion. A lightweight setup check
can be evaluated if needed; camera movement must not silently preserve assumed
mapping quality.

Acceptance is useful region discrimination and reliable joint task review with
acceptable setup/reminder burden, not mathematical exactness. A larger comparison
of page checks versus the same checks plus optional gaze should measure correct
completion, missed omissions, false/unnecessary reminders, rework and total time
including setup/retries. Freeze task-specific thresholds/scoring before that
comparison; a single development success is not a general accuracy claim.

Pretrained-weight/output verification or personal neural adaptation remain
conditional diagnostics if region-level performance is insufficient. They are
not mandatory prerequisites for the heatmap use case. Failure of the auxiliary
channel must not block task completion or camera-free checks.

## Status

The initial 3 November decision changed acceptance without changing software. The
4 November desktop 0.16.0 increment now implements the separate aggregate path;
see [software verification](../../prototypes/aoi-companion/verification/ATTENTION_HEATMAP.md).
The old point gate remains unchanged. No new human region-utility result or model
training is claimed.
See [task review](2026-11-03-task-review.md),
[latest point diagnostic](../../prototypes/aoi-companion/verification/VISION_INPUT_LIVE.md)
and [Vision issue #1](https://github.com/EnjiXiong/sage/issues/1).
