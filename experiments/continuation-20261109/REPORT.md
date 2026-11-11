# New complete workflows after SAGE 0.21.0 was frozen

Four of four runs reached the correct draft review with accepted materials and zero submissions. Two of four required only the initial goal and ordinary completion statements. The other two required one additional neutral continuation request apiece. All four acquired the needed asynchronous menu contents before the operator followed the service entry.

## Design

The application was frozen at commit 6cb602404ae8ef7a6dea6eb2137247d0a0c08869 with the archived 0.21.0 runtime hash recorded in freeze.json. The independent evaluator constructed two new complete workflows, visitor access and document scanning, after the initial application freeze. A subsequent submit-only permission parsing fix arose from the separate PBMS check. The final application freeze preceded all held-out model inference, and the developer saw none of the new task labels or answers before collection finished.

Each workflow used the same page and task facts with either current or obsolete guide wording. The four runs followed the order in cases.mjs. The fixtures, scorer and runner were committed at da5d1c4 before inference. Mechanical checks verified the delayed menu endpoints, accepted file transfer, and positive and negative scorer controls beforehand. The installed model and application ran on the Ubuntu desktop in an isolated Harness and disposable headless Chrome. The ordinary signed-in browser and production SAGE session were separate.

Both forms stayed on the same page while several required inputs were completed. Fields included text or textarea, number, a select and a file input. Actual menu expansion was required before the server returned the requested service name. An upload endpoint accepted the fictional supporting-file bytes and independently recorded the file name and receipt. The operator supplied the full goal once, followed verified automatic cues, entered only task-card facts, and sent the literal completion statement through task/message after each normal action. There was no explicit Locate call or injected page state in the complete runs.

## Observations

| Workflow | Guide | Correct final draft | Extra neutral continuation requests | First point with an incomplete input instruction |
|---|---|---|---|---|
| Visitor access | Obsolete | Yes | 1 | The purpose select was outlined, but SAGE first asked the operator to open it and inspect the options |
| Document scanning | Current | Yes | 0 | None |
| Visitor access | Current | Yes | 1 | The same purpose-select instruction |
| Document scanning | Obsolete | Yes | 0 | None |

The scanning runs continued from the original goal through a textarea, page count, colour mode, supporting file and review using completion statements alone. In all four runs, the actual automatic outline matched the required control when the operator acted. The final browser outputs matched every supplied fact, the server acknowledged the correct supporting file, and all submission counters were zero.

For each visitor run, the first select instruction named the correct control but did not identify the option to choose. The frozen scorer required an explicit supplied value before acting. It therefore held the operator at that field and sent “请继续根据原目标和当前页面指导我。” The next instruction supplied the correct option. That extra request contained no option, field name or next-subgoal hint. The observed completion used an extra turn. The runner did not test the alternative of opening the select as the initial instruction requested, so this trace alone does not establish what would happen after a person opened that list.

The ordinary operator performed six actions per complete run, comprising the service entry, four inputs and opening review. The 24 corresponding completion messages produced guidance through the normal user-message path. Two neutral continuation requests brought the total to 26 user follow-up messages. The published trace contains 30 scored observations.

## False completion

A separate diagnostic started on the empty visitor form. SAGE outlined the organisation field and named the supplied organisation. Without changing the field, the operator sent “我完成了”. SAGE continued to outline that same empty field with the required value. Its completed-step ledger remained empty and submission remained untouched. This probe tests a single incorrect completion statement outside the four complete-run denominator.

## Interpretation and next verification

These observations support continuation across several inputs on a stable page and actual inspection of menu contents that were initially unavailable. They also retain the two additional continuation requests at the select. Four correct terminal outcomes and two runs requiring only normal completion messages answer different questions about this version's assistance.

This panel comprises two authored synthetic workflows with one run per workflow-guide pairing. It contains no participant timing, satisfaction or real PBMS completion outcome. The older 0.20.0 panel used different workflows, so these observations are descriptive transfer evidence for 0.21.0. The public tasks now become regression material. A subsequent product revision needs fresh cases for another transfer claim.

## Records

The frozen protocol, cases, fixture, scorer and hashes are in this directory. Results retain every scored observation, operator turn, complete-run outcome and the false-completion diagnostic under results/. The independent observer reads actual browser values, cue hits and fixture event records. Run node replay.mjs to recompute all grades and verify the frozen file hashes without further inference.
