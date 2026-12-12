# Cognitive dashboard: behavior and limitations

The **Cognition** tab appears next to Chat and Trajectory in the DSH Web GUI. See the [installation instructions](../README.md#install) to add it to a profile and the [design notes](DESIGN.md) for the layout and accessibility rationale.

## What it shows

- **Presentation.** Each response that published a presentation shows a card at the end of that response, with the problem, the implicit criterion the response optimized for, what the proposal would be under another criterion, the proposal, assumptions, consequences, uncertainties, evidence, notes, and two to five directions to explore. Select one or more directions, add a question of your own, and **Send to chat** delivers the message to the main chat as your turn. The **Cognition** tab's first section is the presentation **settings** — the mode and one line of explanation — not a second card.
- **Objective tree.** The root is at the centre, with objectives and components arranged in rings by depth. Node size shows investment (linked tasks and findings, plus commits touching implementation paths) relative to the largest branch. The acceptance ring shows the share of recorded milestones that are complete. Neither is a score. The current path is highlighted and shown as a breadcrumb. Select a node to see its tasks, open findings, links, relationships, investment breakdown, milestones and last activity. Search, zoom, pan and collapse are available in the tree.
- **Current task and other open work.** The view shows the current task, how recently it was updated, and this session's work since `task/current` was last written (turns and tool calls), and the other recorded tasks below it. The label is the commitment and the value is the progress, so the main line states what the work is and what done means; the freshness line makes a record that has not kept up with the session visible. The full text is available in a tooltip when the description is truncated. `Not recorded` does not mean that nothing remains.
- **Open findings.** The view shows the open count and lists findings by priority, with their kind, age, status and staleness. It distinguishes a missing or unreadable ledger from a readable ledger with no open findings.
- **Recall block.** The view displays the text supplied by the model, preserving line breaks and indentation. It does not include or mark as seen the bird's-eye check (`BIRDSEYE`) that can be added to a session's prompt once per error. The view distinguishes a missing block, an unreadable block and an unavailable model service.

## Data sources

The Host publishes one session projection (`dashboard`), which the Web client reads with `useProjection`. The Host calls `snapshot(root)` and `recall(root)` on the model plugin's `cognitiveGraph` service rather than reading or re-projecting its event log. The two reads share the model's cache. A profile without the model plugin shows no objective tree or recall block; findings remain available independently.

The Host reads findings directly from `.dsh/cognitive-findings/findings.json` in the workspace. It resolves the workspace from the session header's working directory, using the nearest ancestor containing `.git` or the directory itself if no ancestor contains it. If the session's effective working directory changes, the dashboard can still show the workspace from the header.

The presentation is part of the response text, not a dashboard document. The agent ends its answer with a fenced `cognitive-presentation` block holding one JSON object; the Host folds that block out of the session's assistant messages into the projection. Each completed turn's tail draws its own card, so an older response keeps its card after a later one publishes. The chat hides the raw block with a fence layer. Legacy `presentation_publish` tool calls are still folded for presentations recorded before this format. The dashboard writes no ledger — no graph write, no findings write, no command row.

The mode is `presentationMode` on the dashboard entry, and the tab changes it per workspace through the host `/presentation` command; the choice is stored in `.dsh/cognitive-dashboard/settings.json`. `on` (default) asks for the block on every response, `off` removes it. There is no "when needed": deciding that a response deserves the review is itself a judgment made inside the frame that may be drifting (D117). The tab holds only the on/off choice and one line of explanation; it does not duplicate the card.

The selection is sent through the Client `conversation` service, addressed to the session whose tab or card is open. The message is an ordinary user turn, so the agent sees it in the chat with the rest of the discussion; no separate advisor session or extra context transfer is involved.

## Limitations

- The projection refreshes after relevant session events (tool result, turn end, user message or command completion). An external edit does not appear until the next event; there is no manual refresh button.
- The model's `contextLimit` bounds the map in the recall block and `recallLimit` caps its constraints, risks, preferences and decisions per section. The graph snapshot behind the tree is bounded separately to 200 nodes, 400 edges and 20 inference rows.
- A commit touching paths linked to two components can count toward both. If Git cannot read a repository, the commit count is a lower bound, not an exact zero. The node details identify the affected implementation paths.
- The DSH ToDo panel can overlay the view while tasks are active. It is part of the host UI, not the dashboard.
- The presentation is session-scoped, not workspace-scoped: another session sees its own. A fork does not inherit its parent's presentation, because inherited events create no presentation. The tab is the latest response's presentation, not a history; the per-response cards in the chat are the history.
- A later block in the same turn replaces the earlier one for that turn's tail and for the tab; the message text keeps both. The revision counts admitted presentations in the session.
- The projection keeps the last 20 turns' presentations. A turn older than that no longer draws its card, though the block remains in the message text.
- The mode is per workspace: another workspace keeps its own choice. The setting file is written only by the `/presentation` command.
- The block is hidden by a fence layer. If the client plugin fails to load, the raw JSON is visible in the message; the card would be missing too.
- In `on` mode the frame's own length is added to every response. There is no extra tool step, but the response is longer.
- Suggestion diversity is prompted, not verified. The card cannot tell whether directions differ in evaluation scope, criterion, or framing; that remains the reader's judgment.
- The send path needs the session scope the tab or card is drawn in. If it is rendered without a session (as in the render tests), the button reports that it cannot send rather than choosing a session.
- Sending while the agent is running queues the message (the Harness queue behavior); the view reports that the message was sent, not that a turn started.
