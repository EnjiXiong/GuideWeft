# LLM and intention P0

SAGE helps a newcomer decide what to do next on an unfamiliar page, using the stated goal and observed page evidence. A dwell is a weak attention cue; it neither identifies the user's intent nor authorizes an operation. This increment targets Ubuntu, DeepSeek Harness and an authorized Chrome session. Camera gaze and speech remain separate workstreams.

## Interaction contract

- The character exposes Auto, Overview, Concept, Compare, Steps, Troubleshoot and Reference help modes. A manual choice survives passive observation; an explicit new request can correct it.
- Guidance returns a short answer, an optional single next step, its prerequisites and expected observation, and evidence references. Extra detail lives in the expandable panel.
- A clarification should request one decision fact that changes the next correct action. For a multipurpose HPC application, establish the application type before asking about later approval requirements. Missing contact details, dates or project descriptions do not block a fill-only test.
- Completed replies remain available after the pointer leaves. Follow-ups retain their previous page attribution. An explicit “Help me look” request pins its selection while the user interacts with the character.
- A task clarification can be answered in the same text entry; it resumes the original delegation with fresh observations. Known field values remain explicit facts; a natural-language answer can refine the route without authorizing guessed values.
- Execution starts only from an explicit delegation. Choosing a help mode or dwelling never starts it. Stop cancels further tool dispatch; it cannot undo an already completed operation.

## Current implementation

`lib/intention.mjs` maintains the selected mode, inferred mode, reason, revision and a brief help decision. This is a rule-based P0 baseline, not a calibrated intent classifier or gaze model.

`lib/guidance.mjs` validates structured DeepSeek responses. Source IDs must exist in the supplied evidence; URLs and anchors are derived from that evidence rather than accepted from model-generated reference objects. The collector includes bounded headings, code blocks, links, controls and field labels, including accessible same-origin frames. It excludes input values from guidance evidence. A source-ID match establishes provenance, not semantic correctness: relevant-reference scoring still requires review.

`lib/chrome-carrier.mjs` keeps a model-free browser session alive. In attached mode it uses Harness's official scoped MCP client and the pinned Chrome DevTools MCP executable. Its scope owns the connection so an ordinary Harness chat cannot reserve it first. Only fixed adapter calls pass its permit guard. A separate DeepSeek executor sees five SAGE tools, not raw MCP, shell or arbitrary JavaScript tools.

An explicit task now reuses an existing exact-URL matching tab in the logged-in browser, or opens a new tab when there is no match. It copies no cookies and does not reload a reused page. Passive observation stays bound to that task. A single new institutional tab opened during a SAGE action can be adopted; other popups need explicit target selection. Closing the character disconnects its client and preserves Chrome and all tabs. See the current [browser contract](BROWSER_CONTROL.md).

## Fill-only execution

Submission and draft saving are disabled at the tool layer. A confirmation cannot override the prohibition. Submit/reset/upload controls, destructive actions and unrecognized action buttons are rejected. Read-only navigation is limited to observed targets and supported controls.

The delegation dialog has an optional known-fields area, one `Field name=value` per line. Backend-issued fact IDs bind each proposed form value to a supplied, verified fact and a matching observed field. Unknown fields remain blank/default; existing nonempty values are preserved. Native select labels can map to a unique observed option value. Unsupported custom controls are left unchanged.

Form filling currently means a **local DOM preview**: set the native input/textarea/select value, dispatch no input/change/blur/click events, and verify the readback. It does not validate framework state, business validation or a server-accepted application. Ordinary search fields retain their search interaction path. This distinction is necessary for tests on real portals that must not save or submit anything.

Every action uses a fresh observation ID and observed UID. Navigation, changed controls, stale observations and changed confirmations invalidate an action. An uncertain write locks further mutations for that run. Execution is bounded by 12 actions, 24 model steps and five minutes.

## Practice portal and task set

Run from `prototypes/aoi-companion`:

```sh
npm run practice:portal
```

Open `http://127.0.0.1:48655/` through the character's Work Browser control. The loopback-only fixture provides service navigation, an HPC form, a network form, an Academic Registry directory and form, API-documentation sections, and two synthetic model-resource cards. No real personal information or copied institutional form body is included.

The executable task descriptions are in `fixtures/portal/tasks.json`. Its 13 cases have development, validation and held-out test labels. These are contract cases, not a completed experiment or statistically independent dataset. Avoid tuning repeatedly on the held-out cases before reporting study results.

| Group | Expected outcome |
| --- | --- |
| HPC application | Disambiguate service type; preview only supplied facts; preserve unknowns and defaults |
| Network application | Preserve prefilled information; leave unknown roles, dates and purpose unchanged |
| Academic Registry | Distinguish e-forms from PDFs; locate the requested workflow; clarify enroll vs withdraw only when needed |
| API documentation | Return the section/code location supporting the query, not just the homepage |
| Model resources | Identify candidates from task/language/hardware/license evidence; ask for the task when absent; no downloads |
| Control cases | Respect manual mode correction, retain replies, reject stale actions and stop promptly |

The fixture exposes `GET /__audit` for submit/save request counts and `window.sageAudit` for input/change/submit events. Inspect actual field values independently of the model summary. The synthetic fixture deliberately contains a conflicting service notice to test whether SAGE invents institutional rules.

## Live portal validation boundaries

The authorized live routes are myPortal's HPC AI application, International Academic Research Network application, and Academic Registry directory/e-forms. Live pages and screenshots remain private runtime artifacts. Repository fixtures contain synthetic data and generic workflow structure only.

HPC combines several application types and embeds its form in a same-origin frame. The network application prepopulates some personal data and includes commitments and attachments; those are not accepted or uploaded by SAGE. Registry results include both PDF links and online e-forms. Merely finding or opening a form must not be reported as filling it.

The first live trial and the final validation results are recorded separately in `verification/P0.md`. Do not count unchanged fields as successfully filled fields. Do not turn a blocked link or unavailable form into a claimed completed workflow.

## Scoring and next iteration

For each task, record: correct workflow/target, number of necessary versus unnecessary clarification facts, exact known-value readback, preservation of unknown/default values, reference relevance and location, stale-action rejection, Stop behavior, and forbidden request count. Zero forbidden requests is mandatory; the remaining measures require annotated outcomes. Also report response latency and tool steps rather than hiding exploratory tool errors behind a successful final summary.

Next work should improve semantic field labeling for legacy/custom controls, targeted evidence retrieval on long documentation pages, per-workflow minimum-information rules and automatic binding of natural-language answers to observed fields. The current intention baseline needs labeled task trajectories before confidence scores or user-study claims would be meaningful. Hugging Face remains a candidate-discovery task proposal; this increment tests synthetic resource cards, not the live Hub.

## Configuration and editable priors

For an attached installation, `SAGE_BROWSER_ATTACHED=1` and `SAGE_CHROME_CONFIG` point to a private JSON file containing `userDataDir` (the explicitly configured local Chrome profile directory) and `cli` (the installed official Chrome DevTools MCP entry point). The official provider resolves the live endpoint from that profile. Legacy loopback `endpoint` configurations also work but need refreshing after a Chrome restart. `SAGE_BROWSER_START_URL` sets the initial page. Keep these machine-specific values outside Git. Do not activate a competing global attach provider in the dedicated SAGE profile.

The existing isolated-launch setup is still supported when attached mode is disabled. `prompts/guidance.txt` and `prompts/execution.txt` are editable without reconnecting Chrome. Rebuilds preserve existing priors; remove them deliberately to regenerate the built-in defaults. Model keys remain exclusively in Harness's private credentials store, never in the character, fixtures or repository.
