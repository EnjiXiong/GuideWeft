# Archived coordination protocol — optional diagnostics

**Superseded as the primary evaluation after instructor feedback on 4 November 2026.** The active [whole-system protocol](../system-study-20261104/PROTOCOL.md) evaluates current workflow vs usable SAGE in one short session, plus team-run end-to-end readiness checks. The original text below preserves the earlier candidate design and its limitations. Its 288 replays, A/B/C participant comparison and speech/gaze sub-studies are no longer required or scheduled as primary evidence. The replay implementation may be used to diagnose specific system failures; `formal` in the legacy CLI means a frozen diagnostic run, not the new main study. No formal model or participant data were collected under this design.

Status: implementation and software verification; no formal model results or participant data. All authored answer keys await independent human adjudication. The existing 0.17.0 application is unchanged.

## Research question and claims

When a web task requires consulting a document, how does allocating model inference and user intervention using evidence and task state affect guidance quality, computation, interruption and recovery? The intended contribution is a measured coordination mechanism with explicit limits, rather than a count of integrated modalities.

| Claim | Evidence required | Insufficient evidence |
|---|---|---|
| Correct grounded guidance | Reviewed route/material/clarification rubrics and independently judged source support | Valid JSON, existing citation IDs, model self-rating |
| Lower inference cost | Same-model paired R/S replay, intent + guidance calls, tokens, errors and latency | Comparing different models; excluding failed trials |
| Better intervention timing | S vs S-no-timing at prespecified eligible/ineligible events, false alerts and omissions | Fewer alerts alone |
| Efficient real task completion | Later stable-version B/C participant comparison, independent terminal observations and failure-inclusive time | Fixed-event replay duration or model `done` |
| Useful modalities | Speech critical errors/correction costs; page-checker observable omissions; optional gaze coverage and unknown/error rate | WER alone, heatmap appearance, assumed understanding |

## Task construction and review

There are 12 development and 24 candidate test tasks: four/eight per domain (reimbursement-inspired, booking, borrowing). All are fictional Chinese micro-workflows. Reimbursement motifs reflect the supplied guide; this is not an accurate PBMS replica or institutional policy source. Initial facts, route controls and short sufficient guide excerpts are supplied identically to all arms. Guides respect the existing 3,000-character/16-chunk limit; full Word ingestion is not evaluated.

Rules include quota history, conditional approval, conflicting/missing rules, unknown user facts and exact fact corrections. Development/test template labels are disjoint. Test layout variants currently change fixture presentation/metadata, not real browser perception; there is no claim of out-of-distribution layout generalization. Related rules and shared controls remain correlated across tasks. Task authors have already seen the candidate test set; it is a future locked evaluation set, not an independently held-out benchmark.

`tasks/*.json` are public observations/instructions; `gold/*.json` are evaluator-only authored expectations. Runtime adapters/providers never load gold. A different team member must independently solve each case, inspect conditional materials, label permitted equivalent answers, resolve disagreements and sign a separate review record. Automated tests cannot establish semantic gold correctness. If answers change, update the authoring source and rebuild, then re-review changed hashes. The review record does not silently override executable scoring: put approved aliases into the gold source before freezing.

Unresolved cases must be revised/reviewed before the planned 24-task freeze; do not silently exclude hard cases or substitute after seeing results. Independent review means independent of task authoring/implementation; a field containing a reviewer name is only an attestation, not identity authentication. Preserve review notes and adjudication history outside public release if they contain personal identifiers.

## Numeric conditions

| Arm | Shared controller, evidence, guide, model/prompts and task memory | Local intent / 30 s evidence reuse | Automatic page guidance | Page omission review |
|---|---|---|---|---|
| R | Yes | Off / off | Off | Explicit request goes to same model |
| S | Yes | On / on | On | Existing guarded checker |
| S-no-local | Yes | Off / off | On | Same as S |
| S-no-timing | Yes | On / on | On | Existing checker, explicit-selection wrapper removes discretionary quiet/dedup delay |

R is a matched reactive **stateful** baseline; it is not a stateless chatbot. R and S-no-local still retain explicit Stop and essential controller protections. S-no-timing is a **reminder-timing ablation**, not removal of every timing rule: page-transition typing guards, cancellation, pending clarification and busy-operation protections remain. It is implemented in the research adapter because the shipped controller has no general timing flag. Do not describe it as the unmodified production configuration.

This first factorial subset isolates the combined local routing/reuse package and the reminder timing package. It cannot identify independent effects of routing vs reuse, task memory, every multimodal component or interactions between all mechanisms. Those require additional prespecified contrasts.

## Execution and analysis boundaries

The planned formal schedule is 24 tasks × 4 arms × 3 repeats = 288 trajectories. Seed 20261104 shuffles task and arm order within repeats. Freeze the schedule, review record, source hashes, model identifier, temperature 0, disabled thinking, max 1600 output tokens and no retry before test execution. Pin or record the provider's actual returned model identifier; an alias alone does not guarantee immutable model weights. Do not pool runs across model updates or changed versions without labelling them.

The provider timeout is 60 s; the reused controller may cancel earlier at its unchanged guidance/intent limits (45 s / 25 s). Such cancellations are recorded, not retried. The endpoint is frozen alongside the requested model. These are execution limits, not human task time limits.

Each scripted event carries a virtual `atMs`. It reproduces a controlled evidence opportunity, not a user's decisions. Requests run to settlement unless an event explicitly asks for asynchronous refresh, making elapsed scenario time distinct from wall-clock API latency. Since page changes are fixed regardless of advice, these are open-loop replays. No task-success or human-time result can be inferred from replay alone.

Keep failed and missing trials in denominators. There are no automatic retries. A transport failure, malformed response, suppressed late response or controller error must remain visible. Score every planned row even if a run was interrupted. Truncated/corrupted logs stop scoring for repair; never discard damaged tails silently. Interleaving limits temporal drift but cannot eliminate provider load effects.

Primary numeric analysis: per-task paired R vs S guidance correctness and total inference cost. Report quality and cost together, including all failed outputs. Automatic `contractPass` only checks authored structural expectations; `semanticCorrect` remains null until human review. Repeated runs and events are nested within task, not 288 independent tasks. Aggregate repeats within each task for paired differences; use task-level intervals/permutation, state the small authored task population and domain dependence. S-no-local and S-no-timing comparisons are secondary mechanism tests; report them separately with uncertainty, avoiding many unplanned significance tests.

After gold freeze and real execution, give shuffled response packets to two human judges without arm labels, call counts or latency. They see the same goal, guide, facts and event history. Record semantic correctness, material completeness, unsupported claims and source support; retain initial labels and adjudication. Content can reveal condition, so this is condition-masked review, not a double-blind experiment. No LLM-as-judge is substituted for independent review.

## Logs and terminal scoring

`manifest.json` records run kind and hashes. `schedule.json` is the intended denominator. `events.jsonl` is append-only and hash-linked, with monotonic wall time plus virtual scenario time. It retains inputs, raw responses, validated observations, errors, source references, intent and guidance calls, tokens, reminders and Stop events. `trials/*.json` survives interrupted runs and each saved result is bound to its journal terminal record by hash. `scores.json` retains per-event failures and missing planned trials. Calls and costs are computed from the journal, including attempts whose result file is missing. Missing token usage is counted separately; reported-token sums are not necessarily full cost. Scoring checks the original source/protocol, task, gold and manifest hashes; changed analysis requires a separately labelled re-analysis. Response packets and the separate condition key go under `review/` and `private/`.

`newGuidance` means the controller made a current guidance/cue available during an event, including redisplay following an explicit refresh; it is not a novelty metric. A request starting without a delivered response is not counted as delivered guidance. API wall intervals include adapter/log overhead; raw provider latency is not participant waiting. Model call identifiers distinguish intent from guidance. Every unfinished call is reported separately rather than assigned zero latency.

Software smoke, synthetic model development, synthetic formal runs and future participant records must remain separate. Current logger rejects participant runs, raw audio/images and common credential fields; it is scoped to synthetic inputs. Hash chaining detects accidental edits, not adversarial tampering. Model latency sum and union are distinct; user-blocked time is **null** when no user observation exists, not zero and not model latency.

An independent terminal observation must come from a sandbox state snapshot or human assessor. Score the actual route, required values and uploaded materials. Merely selecting a file is not uploading it; model instructions and user `done` are not state evidence. Unknown/conflicting cases may be correctly blocked only for the reviewed reason. This is preparation-state correctness, not successful PBMS submission. The standalone scorer accepts explicit observation provenance but cannot authenticate a caller claiming to be an assessor; the later study collector must provide trusted capture. Failure-inclusive completion cost uses the declared cap for failures while retaining actual elapsed time separately.

## Deferred human study

Recruitment capacity is approximately 12 or fewer. A = website + guide; B = same evidence and reactive assistant; C = SAGE. Main contrast C−B, matched text/HUD; gaze and speech are not bundled into this main comparison. The local preview implements A/B/C interaction plumbing with fixture output only. It is neither the final desktop interface nor a pilot-ready equivalent.

Before formal participants: collaborator feedback → minimum application fixes → equivalent full tasks and A/B/C UI → independent endpoint/log audit → separate pilot → version, allocation and analysis freeze. At 9–12 participants use the planned six-order within-person counterbalance and two matched tasks per condition; if ≤8, narrow to B/C before outcomes. Do not use the same task twice for one participant. Pilot participants are excluded from the formal set when tasks/protocol change. Preserve failures, withdrawals, raw workload ratings and interview counterexamples. No claims of equivalence or thematic saturation from a small convenience sample.

Speech is a later short input/correction sub-study; Vision first evaluates actual observable omissions, with gaze optional and unknown coverage explicit. Real PBMS submission, automatic form writes, desktop changes, live camera use, collaborator messaging and formal recruitment are outside this implementation.
