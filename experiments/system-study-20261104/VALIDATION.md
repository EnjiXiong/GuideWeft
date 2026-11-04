# Design-material verification, 4 November 2026

This is verification of planning materials, not empirical study evidence.

`python3 build_materials.py` generated and checked prospective allocations for N=6,7,8,9,10,11,12. Each slot has exactly two distinct tasks and both conditions. At N=8/12 all condition×period, condition×task and task×period margins are balanced. At N=6/10, condition order and task assignment are balanced; the remaining period×task difference is disclosed in `allocation_checks.json`. Odd N is near-balanced. Actual attrition can disturb any planned balance.

The timing budget sums to 25 minutes, with two 420-second task caps. The maximum plan has 24 user-task attempts from 12 people; these are not observations. The separate system schedule has 16 planned attempts from 8 scenarios. All four capture templates contain headers only. There are zero participant observations and zero completed end-to-end system-check attempts in this revision.

The existing diagnostic harness's 26 tests passed after adding a purpose label to its schedule output, run manifest, freeze manifest and summary. These ensure optional diagnostic runs cannot be presented by their metadata as the new primary system evaluation. Historical mock results are retained at their original source revision and are not new effect estimates. Production source and the installed application were not modified.

Pending: matched complete task fixtures, independent terminal rubrics, participant logging/capture, stable desktop configuration, short-session pilot and protocol freeze. The allocation check does not establish task equivalence, adequate statistical power, usability or application readiness.
