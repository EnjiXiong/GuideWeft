# Software verification — 4 November 2026

This record verifies research infrastructure, not model competence or human benefit. Machine-readable results: [software-checks.json](software-checks.json).

On Node v22.22.2, with the SAGE 0.17.0 controller/task-flow imported from this checkout:

- 26 research tests passed, zero failures. They cover structural and terminal scoring, selected versus uploaded materials, wrong routes/values, missing and altered results, overlapping latency intervals, explicit fact correction, reuse invalidation, Stop with a late response, malformed/failed providers, evaluation-data separation, freeze drift, and A/B/C preview HTTP/state contracts.
- 12 development and 24 candidate test scenarios passed structural checks. Gold is still assistant-authored and independently unreviewed.
- The final four-arm development smoke recorded 48/48 trajectories and 336 event outputs, with no event runtime errors. The 1,466-row append-only journal passed integrity checks. These are generic mock responses; zero trajectories passed all authored answer contracts, as expected for a deliberately non-solving fixture. Do not interpret that count as SAGE accuracy.
- A seeded 288-row formal schedule was generated. Zero formal model trajectories were executed; no API key or real model endpoint was used in verification.
- A/B/C preview uses local synthetic pages, a generic mock assistant and separately stored sandbox form state. Its HTTP contracts were tested; desktop UI parity and full browser usability are not established.

Reproduction from this directory: `npm test`, `npm run validate`, then `node cli.mjs run --mode smoke --out .runtime/new-smoke-directory`. Generate a fresh schedule with `node cli.mjs schedule --out .runtime/new-schedule.json`. Existing output locations intentionally fail rather than overwrite. Raw synthetic smoke logs are local under `.runtime/verified-smoke`; only this aggregate verification record is committed.

The installed application, current production source, camera and real PBMS were not changed. No participants were recruited or counted. Actual-model transport behavior, independently reviewed gold, model output semantics, task generalization and participant completion remain future validation. The test that exercises a passing freeze constructs a simulated review record in a disposable system temporary directory and deletes it; it is not retained or counted as human review.
