# Independent visual planning: prospective closed-loop control

This study corrects the scope of the earlier target-selection comparison. A
prepared target query is not a test of deciding the next task action. The earlier
VLX timing did not include DeepSeek waiting, but it cannot establish planning
ability or whole-task efficiency. Keep those results as a component benchmark.

## Question and arms

Can the installed VLX-Seek checkpoint independently take a task from its initial
page to a correct review/status or appropriately blocked state, with **zero
DeepSeek calls**? What changes when only the planner is replaced?

| Arm | Planner | Locator | DeepSeek dependency |
|---|---|---|---|
| `deepseek_plan` | DeepSeek Flash, screenshot + goal/guide/facts/history | Pinned VLX-Seek | Planner calls only |
| `vlx_plan` | Pinned VLX-Seek, identical screenshot/text contract | Same pinned VLX-Seek | None |
| `vlx_joint` | VLX-Seek chooses action + region in one call | Included in that call | None |

The primary planning contrast is `vlx_plan` versus `deepseek_plan`: identical
visible inputs, prompts, allowed actions, grounding implementation and executor;
only the planning model/deployment changes. The `vlx_joint` arm tests an economical
local architecture without imposing two local calls per action. Its architectural
difference is explicit; it is not the same isolated-planner contrast.

DeepSeek's current official image API is used so neither planner gets privileged
DOM text. The API uses `deepseek-flash`, thinking disabled, temperature 0, at most
192 output tokens. Local planning also uses deterministic decoding and 192 tokens;
the common grounding call uses the official single-grounding prompt and 128 tokens.
The previously pinned 10B checkpoint, NF4 language layers/BF16 visual modules and
SDPA deployment are reused. This does not compare all small models or reproduce
optimized author speed claims.

## Observation, action and ground truth separation

Models see screenshots, the user goal, supplied guide/facts, their own action
history, and truthful scripted user replies/corrections. They do not receive DOM
labels, gold targets, expected final states, or another arm's plan. The browser is
reset between episodes; the local worker is stateless across requests except for
resident model weights. No earlier DeepSeek trajectory is used as a demonstration.

Visual region proposals use only image pixels and fixed connected-component
geometry filters. They do not inspect the DOM or know the goal. These deliberately
simple, high-contrast portal controls make proposal coverage easy; broad visual
detection is not the estimand. The same proposal/locator code is used in the two
separate-planner arms. The joint arm gets only the image-derived region references.

The executor only dispatches `click` and `fill` coordinates into an isolated
fictional page. It supplies no business decision. `ask`, `finish`, and `blocked`
are model decisions. A deterministic parser accepts one unambiguous JSON object,
optional irrelevant null fields, a non-executed reason, and harmless Python-literal
`None`/booleans via `ast.literal_eval`; it never repairs a semantic decision or
calls another model. The same normalization applies to every arm.

Hidden browser state is read only by the coordinator for scripted events, audit
and final scoring. It is never included in model inputs or used to automatically
finish a task. A model must explicitly finish/block; then the independent rubric
checks actual page, route, values, material state, required questions and corrections.
An early claim of completion fails. All operations stay inside a disposable local
portal; no real form, document, audio or final submission is involved.

The local inference child accepts no credential argument and disables socket
connections after loading from local files. Each local-only episode additionally
asserts that the API adapter's actual-call counter did not increase. All requests
are serial, so local episodes cannot wait for a concurrent DeepSeek plan.

## Tasks, allocation and budgets

Twelve prospectively authored synthetic tasks cover ordinary/conditional routes,
prepared materials, record queries, missing facts, unavailable facts, missing or
conflicting rules, goal correction, fact correction and preserved prefilled dates.
They include four fictional domains and English/Chinese pages. Task inputs and
expected outcomes are authored before any formal model run. The separate
development task is excluded from the scored set.

Each task receives all three arms, twice: **72 episodes**, with a seeded shuffled
task/repeat block order (20261102), counterbalanced six arm permutations. Browser
state, facts and history reset for every episode. The same correction event occurs
after the first route transition or first project-code entry, as declared by each
fixture, rather than an arbitrary wall-clock time. Corrected context is explicitly
provided; this tests planner recovery, not free-text intention extraction accuracy.

Limits: 12 decisions, 2 user questions, 150 s per episode, 60 s per model response.
Loading and two development warmups per planner precede timing. Keep weights
resident. No downloads, package installation, additional inference or real voice
tests run concurrently. No retry, semantic repair, model fallback or post-failure
selected rerun is permitted. Five consecutive infrastructure failures stop the
whole attempt, retaining completed and unattempted counts. Model/task failures
remain ordinary failures and do not change the schedule.

## Outcomes and analysis fixed before evaluation

Primary: independently scored whole-task success. Report actual DeepSeek/local
call counts, decision-format validity, premature completion, wrong values/routes,
questions and failure categories. The redundant-question metric is a bounded
proxy: asking a fact already supplied, plus the rubric's missing-rule questions;
it is not a complete semantic measure of question usefulness.

Measure whole-episode wall time from browser reset to finish/failure, including
screenshots, proposals, planning, grounding and action dispatch. Record these stages
separately; simulated human reply time is excluded and declared. Report all-attempt
time and successful-episode time, never interpret fast failure as fast completion.
Also report a prespecified failure-penalized duration: actual successful duration,
150 s for failure. That penalty is an analytic score, not observed waiting time.

Use 10,000 paired task-cluster bootstrap resamples, seed 20261102, averaging repeats
within each of the **12 task configurations**. Report 95% descriptive intervals for
success differences and mean stage/episode/penalized-duration differences. Repeats
are not independent tasks. No noninferiority or population-equivalence conclusion
is planned. This resource-bounded pilot has wide uncertainty (worst-case Wilson
half-width roughly 24.6 percentage points at n=12), shared templates and no
independent human annotation; no retrospective power claim is made.

## Freeze and publication

After development-only interface checks, hash prompts, parser, executor, proposals,
fixtures, schedule, scoring, provider/worker code and environment before the first
formal request. Retain all development attempts, including the initial strict-null
format failure and premature finishes. Never tune a frozen policy using test outcomes.
Publish the protocol, code, synthetic fixtures, derived actions/metrics, uncertainty
and failures. Credentials, raw provider replies and private runtime stay outside Git.

Sources: [DeepSeek official image input](https://api-docs.deepseek.com/guides/vision/),
[VLX-Seek official model](https://huggingface.co/omlab/VLX-Seek-1.5-10B),
[pinned VLX implementation](https://github.com/om-ai-lab/VLX-Seek/tree/710d4b1b8f267bbc68b0d52986e155dbc1f5236e).
