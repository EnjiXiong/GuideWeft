# Window-local task commands — 4 November 2026

## Product decision

The task remains the user's activity; SAGE should require little attention to its
own controls. The user selected shortcuts inside SAGE only, using ordinary keys
instead of F8/F9. This supersedes the preliminary proposal for global shortcuts.

- **Enter:** explicitly confirm the current step as completed and request the
  next supported instruction.
- **R:** reacquire page evidence and request guidance, using the existing local
  reuse policy where the context is still valid.
- **Hold Space / release:** retain the existing record / finish gesture.

Task shortcuts operate when SAGE has focus on its title or another non-editing
window surface. Click the title or reach it with Tab. Text inputs, focused
buttons, menus, modal dialogs and modified key combinations keep their existing
semantics. There is no global key listener or browser key interception.

## Minimal surface

The first menu level exposes re-guidance, omission review and a new task.
Occasional controls, task information and the optional heatmap live under
Settings and tools. Pause/End remain available. The current card, microphone,
contextual primary action and active Stop remain; no standing shortcut tutorial
or additional gray explanatory footer is introduced. Discoverability uses
tooltips and the relevant action label.

## State and evidence

The shortcut request carries the task identity, revision, current step identity
and stopped state. Backend validation rejects stale state and pending questions,
recording or conflicting operations. Enter is disabled while a review notice is
being shown and never dismisses it. A held key produces one operation until a
real release; losing focus clears the latch.

Enter is a user-attributed completion statement. It cannot fill, save or submit
the webpage and cannot independently verify a completed form. R does not send
or clear an unsent draft. Stop and stale-result cancellation retain their
existing authority. The request uses no extra intent-classification call;
subsequent guidance can still require a model call when fresh evidence changes.

See [verification](../../prototypes/aoi-companion/verification/KEYBOARD.md).
