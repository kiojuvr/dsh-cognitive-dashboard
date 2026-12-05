# Cognitive dashboard design

The **Cognition** tab appears in the conversation view of the DSH Web GUI.
The layout and information order draw on the *Practical Guide to Dashboard
Design* from Japan's Digital Agency. For usage and limitations, see
[Behavior and limitations](DETAIL.md).

## Purpose

When users open a session or reach a stopping point, they can see the overall
objective, the current task, and other unfinished work in one place. That
helps them decide whether to continue, change course, or pause. The dashboard
is read-only: it does not judge the work or block progress.

## Information order

| Order | Section | Purpose |
|---|---|---|
| 1 | Presentation and directions | Shows the issue the agent wants judged, and lets the human pick a direction or write a question. |
| 2 | Objective tree | Shows how components support objectives and which branch contains the current work. |
| 3 | Current task and other open work | Shows the tasks relevant to the next decision. If text is truncated, the tooltip provides the full text. |
| 4 | Open findings | Lists findings by priority and shows their kind, age, and staleness. |
| 5 | Recall block | Shows the text the model plugin supplies to the session, preserving indentation and line breaks. |

The presentation comes first because it is the only part of the view that is
waiting on the reader. Everything below it is context for the same decision.

The tab label is the visible title. A visually hidden `h1` preserves the
heading for screen readers without repeating it on the page. The detail panel
sits beside the tree and wraps below it when space is limited. Bottom padding
keeps content clear of the floating composer.

## The presentation

The presentation is the agent's answer to "what should the human judge here?".
It is free text with optional sections — problem, proposal, assumptions,
consequences, uncertainties, evidence, notes — rather than a fixed report
template, because a rigid template would shape the question instead of
describing it. Two to five directions follow. They are checkboxes, not prose:
the reader can select several, add a question in their own words, and send the
result to the main chat as their own message. That message is the only thing
the view sends; it is composed from the title, revision, and the selected
direction texts verbatim, so nothing is paraphrased between the choice and the
agent.

The directions are meant to differ in evaluation scope, evaluation criterion,
or problem formulation. The interface cannot verify that difference, so it
does not pretend to: it shows the agent's kind label when one is given and
leaves the judgment to the reader. The one mechanical check is a warning in the
tool result when every direction uses the same kind — a nudge to the agent
before the human sees the list, not a gate.

A settled presentation stays visible with a `settled` label. It is history the
reader may still want, not a decision that was taken automatically.

## Reading the objective tree

- **Position.** The root is at the centre, with nodes arranged in concentric
  rings by depth. Solid lines represent `serves` and dashed lines represent
  `requires`. The current path is marked by fill, outlines, thicker edges, and
  a breadcrumb, so it does not rely on colour alone.
- **Node size (investment).** Size reflects the combined count of linked tasks,
  findings, and commits touching implementation paths for the node and its
  descendants, relative to the largest branch. Documentation links appear in
  the details but do not contribute to the commit count.
- **Ring (acceptance).** The ring shows the share of recorded milestones that
  are complete. If no milestones are recorded, there is no ring. Neither node
  size nor the ring represents a score or a pass/fail threshold.
- **Navigation.** Users can search, zoom, pan, and collapse branches. The tree
  exposes `tree` and `treeitem` roles to assistive technology. Arrow keys move
  between nodes, Enter or Space opens node details, and Escape closes them.

## Data sources and missing information

The host reads the tree and recall block from `@kioju/dsh-cognitive-model` through
its `cognitiveGraph` service and reads the workspace findings ledger directly.
The web client renders the host's `dashboard` projection. The model plugin
owns event-log projection and recall assembly.

The presentation is the dashboard's own document at
`.dsh/cognitive-dashboard/presentation.json`. The agent writes it through
`presentation_publish`; the host reads it in the same pass as the other two
sources. It is deliberately not a graph node (the graph is durable knowledge
with supersession semantics, not the current state of one deliberation) and not
a findings row (a finding is deferred work, not a question for the human).

The view distinguishes unrecorded data, unreadable data, and an unavailable
model plugin. An unrecorded task list does not imply that no work remains.
If some Git history cannot be read, the dashboard reports the available count
as a lower bound and identifies the affected implementation paths. A missing
presentation is "not recorded", not an error; a file that exists but cannot be
parsed is "could not read".

The recall block wraps long lines without changing the text. It does not
include the bird's-eye check (`BIRDSEYE`) that can be added to a session's prompt
once per error. Viewing the block does not mark that check as seen.

## Colour and accessibility

The dashboard uses the host's light and dark themes. Symbols and text convey
status alongside colour. Tooltips and screen-reader text explain confidence
labels. There is no overall verdict or colour-coded score.

## Design history

The objective tree moved from a list to a radial layout so users could see the
hierarchy, current path, investment, and acceptance together. For recall, the
design favours showing the text supplied to the session rather than drawing a
separate view of the underlying data.
