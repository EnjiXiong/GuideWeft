# Custom choice discovery

A closed, enabled, writable custom combobox with no observed options receives a manual opening instruction. The main task card says to expand the list, retain the existing choice, and report when it is open. Guidance does not auto-click the control. Opening is not selection: the local choiceDisclosure marker records an open only when fresh evidence identifies the same enabled, non-readonly control as expanded. Empty, invalid and unknown native states and unresolved business gaps remain unchanged.

The reader returns option labels only from one explicitly associated, visible listbox in the same document and active surface. Both aria-controls and aria-owns may name the same unique panel. Conflicting associations, duplicate DOM IDs, shared panels, repeated labels, nested choices, editable content and complex dynamic captions yield no usable option set. It does not read the combo's selected value or backing inputs. Native SELECT observation remains unchanged.

A later selection requires an exact current option and the existing user/guide source checks. Neither prose in expectedObservation nor a guide-only option establishes that the option is on the page. Existing nonempty entries retain their comparison instruction; their expected observation cannot assert an ungrounded selected value. Locate-only requests remain locating actions. Checkbox/radio and final-review guards are unchanged.

This is deliberately limited support. Editable/input-backed custom comboboxes and popup structures lacking the explicit association remain unsupported by this new option reader. A popup that collapses before the fresh observation (for example on focus loss) is not recorded as opened solely from the user's report; it remains expansion-not-observed. The change does not claim that every custom picker can complete its workflow.

Validation uses independent synthetic controls, the existing source/final-guard suites, and isolated browser fixtures. No model inference or production interaction is part of these software checks.

## Frozen package checks

Source 2983cc1a4d44e7f479578a5e21713658e2df243f passed 424/424 JavaScript checks with zero skips, including the immutable release source, and 45/45 Python checks (16 HUD checks included). Independent review passed 127 relevant checks, including the actual observer serialization and narrow reader in isolated Chrome. Reader authorship and independent review were separate. Package 0.25.0 uses host-runtime-4b2e797fef15.mjs.

No fresh real PBMS or visible GTK user interaction is established by these checks. Previously tested creation remains retained; original frozen B failures remain, and subsequent full regression/unseen runs are reported independently.
