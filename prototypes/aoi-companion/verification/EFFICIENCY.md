# SAGE 0.12.0 efficiency and fact-update verification

Verified on the Ubuntu desktop on 1 November 2026, using the official installed
Harness and configured `deepseek-flash` model. Code and documents are published
together following 0.11.0 (`28762de1811cb2d8b8f511f34b7dbeae7f5f565f`).

## Software checks

101 Node tests pass. New checks cover classifier bypass, exact choices and deferral,
single-fact updates/deletion, preservation of unrelated facts, cleared old dialogue,
fresh-evidence reuse, invalidation on changed evidence/facts/Stop/expiry, stale step
IDs, complex-language fallback and an adapter that ignores cancellation. The initial
WSL sandbox run could not complete the bridge/server suites; the authoritative run
used the desktop's Node 24.22.1 and passed all 101 tests.

The existing native UI and audio implementation are unchanged. No microphone or
speaker test was performed. The installed Host bundle is
`host-runtime-093cfbde2f37.mjs`.

## Installed actual-model development sequence

The invented resource portal and guide were used. Each case passed on its first
request in this sequence. Counters measure actual model stream requests, including
schema repairs; all ten cases required zero repairs. Request time includes page
observation, model wait where applicable and response handling. The 300 ms test
pacing between cases is excluded.

| Case | Intent calls | Guidance calls | Request time |
| --- | ---: | ---: | ---: |
| Refresh unchanged evidence | 0 | 0 | 0.830 s |
| Explain application purpose | 0 | 1 | 2.049 s |
| Explicit literal goal replacement | 0 | 1 | 2.494 s |
| Ambiguous change | 0 | 0 | 0.116 s |
| Explicit recovery with a new goal | 0 | 1 | 2.617 s |
| Edit one remembered fact | 0 | 1 | 2.688 s |
| Delete one remembered fact | 0 | 1 | 2.208 s |
| Report “done” | 0 | 0 | 0.006 s |
| Complex hypothetical, model fallback | 1 | 1 | 2.399 s |
| Stop | 0 | 0 | 0.007 s |

The checks assert expected state, call counts, unchanged browser URL after messages,
no newly completed step, and recording/TTS remaining off. The query goal selected
the observed records route. A fact edit preserved the other fact and the goal; a
deletion retained only the intended remaining fact. The original private Chrome
configuration was restored byte-for-byte and the synthetic task was stopped.

These ten cases are development checks, not independent accuracy estimates or a
comparison against earlier timings. The later frozen experiment must use paired
inputs, a randomized schedule and declared endpoints. The local grammar is bounded;
general semantic intent accuracy, unseen widgets/portals and human efficiency are
not established here. Raw runtime traces and private endpoints remain outside Git.
