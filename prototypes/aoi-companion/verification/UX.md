# Selective guidance verification — 27 October 2026

Ubuntu SAGE 0.6.0, bridge protocol 7, actual configured DeepSeek model `deepseek-flash`. These are software and synthetic integration checks, not a user study.

## Automated checks

All 51 Node tests pass on the desktop. Native Python compilation and the Host build pass. New coverage includes retained pending questions, answer/defer behavior, stale choice IDs, repeated/consecutive question suppression, evidence-linked options, explicit understanding labels, corrected/deleted memory, late responses and help-mode continuity. Existing browser scope, Stop and fill-only checks remain passing; the executor was not extended.

## Actual model checks

The installed official Harness plugin made real DeepSeek calls on synthetic page evidence through its authenticated bridge. No real institutional values were used and no browser action was requested.

| Scenario | Observed result |
| --- | --- |
| Clear request for a new HPC account | Directly pointed to the observed new-account instructions; no ritual confirmation |
| Unspecified HPC account task with new-account and progress routes | Asked one route-changing question with two observed choices |
| Answer: view an existing application's progress | Retained the answer and pointed to application records without repeating the question |
| A/B categories without definitions or help | Reported insufficient evidence, kept the current choice and did not ask the newcomer to invent a rule |
| Synthetic streaming documentation query | Identified the supplied Streaming evidence and its end marker |

Two initial evidence-gap attempts failed validation of the optional `missing` metadata. The prior was corrected to reserve that array for form fields and use an empty array for missing rules. The targeted retry passed. These failures remain part of the test record; the result is not a claim of perfect first-attempt reliability.

The native GTK window also displayed a real two-choice question. Clicking the observed “view existing application progress” choice sent the answer through the installed bridge, retained the selected information and produced the corresponding next-step guidance. No execution session started. The task/progress panel was inspected with synthetic data; a low-contrast dark-theme dialog was corrected to a fixed light background.

## Reproduce and interpret

Use a fresh, empty SAGE session with no active task/browser observer:

```sh
node scripts/check-guidance-ux.mjs /private/path/to/bridge.json
```

The script uses the configured model and writes synthetic diagnostic records into ignored `.runtime` storage. It restores the initial automatic/pause settings and clears its test task. An optional third argument selects comma-separated case IDs for targeted retries. Raw traces and screenshots are not release artifacts.

The checks establish a working bounded interaction path. They do not establish calibrated uncertainty, semantic equivalence of arbitrary options, human satisfaction, broad portal compatibility or an optimal clarification policy. Stable-key/text checks can miss semantic rephrasings; user information may still require manual correction. Remaining priorities are reviewed newcomer journeys and semantic question quality, as described in [the interaction decision](../../../docs/decisions/2026-10-27-selective-guidance.md).
