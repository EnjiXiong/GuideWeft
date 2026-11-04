# Design-material verification, 4 November 2026

This is verification of planning materials, not empirical study evidence.

`python3 build_materials.py` generated and checked prospective allocations for N=6,7,8,9,10,11,12. Each slot has exactly two distinct tasks and both conditions. At N=8/12 all condition×period, condition×task and task×period margins are balanced. At N=6/10, condition order and task assignment are balanced; the remaining period×task difference is disclosed in `allocation_checks.json`. Odd N is near-balanced. Actual attrition can disturb any planned balance.

The moderator planning budget sums to 25 minutes. Per-task durations are scheduling suggestions, not task or agent execution limits. The maximum plan has 24 user-task attempts from 12 people; these are not observations. The separate system schedule has 16 planned attempts from 8 scenarios. All six capture templates contain headers only. There are zero participant observations and zero completed end-to-end system-check attempts in this revision.

The existing diagnostic harness's 26 tests passed after adding a purpose label to its schedule output, run manifest, freeze manifest and summary. These ensure optional diagnostic runs cannot be presented by their metadata as the new primary system evaluation. Historical mock results are retained at their original source revision and are not new effect estimates. Production source and the installed application were not modified.

## Word-grounded task pack revision

The provided Word text and embedded PNG screenshots image8, image15 and image21 were inspected. The source fingerprint and paragraph mapping are recorded in `assessor/SOURCE_AUDIT_zh.md`; the original document, identities and images are not published. The source is the supplied August 2026 guide, not a live policy check.

`python3 build_task_pack.py` generated the two full task cards, eight synthetic materials, copyable goals, shared guide, printable HTML views and a neutral practice page. The per-task fact-plus-document character counts are 1225 and 1330 (about 8.6% difference); each task has four documents, two matter rows, three required manual uploads and one generated service confirmation. These counts establish structural matching only. The HTML task cards are material viewers, not a functioning PBMS form or an assistant substitute.

The existing production `parseGuide` accepted the shared guide: 1141 characters after trimming the file's final newline, 9 evidence chunks (limits 3000/16). Goals contain 124/131 JavaScript characters (limit 200). No production source was changed and no model call was made for this check.

`python3 -m unittest -v test_materials.py`: **18 tests passed**, including independent hypothetical correct endpoints for X/Y; every critical criterion's failure; selected-but-not-uploaded material; invoice-date misuse; wrong/duplicate allocations; allowed row order and optional payment evidence; cross-case documents; missing evidence/human semantic review; withdrawal and abandonment; correct completion beyond 420 seconds; optional moderator-window accounting without changing task correctness; formal-scoring freeze gate; evidence-file hash/path checks; material links/hash consistency; timing-budget sums and empty data templates. The source of all simulated endpoints is explicitly `software_test`. The blank terminal template returns `needs_review` with no invented scores. `git diff --check` passed.

No browser rendering or real SAGE desktop interaction was claimed for the new materials. No participant latency, satisfaction or success rate has been measured. The timing script is a moderator planning aid. It does not install an agent deadline, turn limit or retry cap. Tasks permit multi-turn continuation and correction; observation timing is controlled by the human moderator.

Pending: the full research form, real desktop/terminal-capture integration, independent human rubric signoff, stable application configuration, short-session pilot and protocol freeze. These are required before formal collection. The scorer operates on independently verified terminal evidence and human semantic judgements; it cannot authenticate observations merely because a JSON field says they are verified.

Task-pack revision v2 removes time instructions from all participant task cards and generated HTML. The scorer has no implicit 420-second correctness cutoff. `study_window_seconds` defaults to null; study cost is computed only from an explicitly supplied, valid moderator observation window. A capture after that window remains independently scoreable for task correctness, while study cost stays unset for review. Allocation tables no longer include a task-cap parameter. These checks do not impose time or retry limits on the agent.
