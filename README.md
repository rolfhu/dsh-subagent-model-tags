# dsh-subagent-model-tags

[![CI](https://github.com/rolfhu/dsh-subagent-model-tags/actions/workflows/ci.yml/badge.svg)](https://github.com/rolfhu/dsh-subagent-model-tags/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@hukj/dsh-subagent-model-tags)](https://www.npmjs.com/package/@hukj/dsh-subagent-model-tags)

English | [中文](README.zh.md)

A DeepSeek Harness plugin that shows each subagent's model name in the session-header subagent panels, and shows the current model name inside a subagent conversation window.

## Screenshots

The model name appears right-aligned on the row's name line — the second line when the row shows a description:

![A single subagent row with the model name impl/st/glm-5.3 on the name line](https://raw.githubusercontent.com/rolfhu/dsh-subagent-model-tags/main/docs/images/one-row.png)

Every nesting level carries its own model name, including provider and reasoning effort:

![Nested subagents, each row showing its own model name such as impl/st/kimi-k3 · high](https://raw.githubusercontent.com/rolfhu/dsh-subagent-model-tags/main/docs/images/nested-panel.png)

Inside a subagent conversation, the breadcrumb panel shows model names too:

![A subagent conversation's breadcrumb panel with model names on every row](https://raw.githubusercontent.com/rolfhu/dsh-subagent-model-tags/main/docs/images/breadcrumb-panel.png)

Inside a subagent conversation, the composer's bottom-right corner shows the model's short name, with the full route and reasoning effort on hover:

![A subagent conversation's composer showing the model short name in the bottom-right corner, with the full route on hover](https://raw.githubusercontent.com/rolfhu/dsh-subagent-model-tags/main/docs/images/model-label.png)

With the Session panel open, hovering a row in its **Subagents** section adds the full model route to the native hover card:

![A Subagents hover card showing the subagent's model route impl/st/glm-5.3 between its name and usage](https://raw.githubusercontent.com/rolfhu/dsh-subagent-model-tags/main/docs/images/session-panel-hover-model.png)

## What it does

- Adds each subagent's model name, right-aligned to the line's right edge, on its row's name line in every subagent panel: the root session's subagent panel, a subagent conversation's sibling switcher, and its own children panel. The name is written as `provider/model · reasoning effort`, at every nesting level.
- The rows' trailing tokens/duration columns are normalized to one width (the widest sub-hour one), so the right-aligned model names line up across rows; a wider outlier column — a duration past an hour — keeps its natural width and its name sits left of the others. A row with no measures at all (e.g. external subagents) reserves the same width on its text column, so it lines up too.
- A subagent with no recorded model, and external subagents that have no local session, show `—`.
- Widens the subagent panels to 460 px (still bounded by the window width).
- Inside a subagent conversation, shows a **read-only model-name label** in the composer's bottom-right corner, where the model selector would sit: the subagent's current model, shown as the model's last path segment — never cut in JavaScript, the row clipping an overlong name with its own CSS ellipsis — with the full `provider/model · reasoning effort` route on hover. On hosts whose own selector already covers continuable subagents (0.2.3-alpha.3 and later) the label hides for them, so the native selector is never duplicated; one-shot and unknown subagents keep the label everywhere. The root session is untouched — its native model selector stays exactly as it is — and there is no label without a recorded model.
- When the Session panel is open, hovering a row in its **Subagents** section adds that subagent's full `provider/model · reasoning effort` route to the native hover card, after its description and before token/duration usage. Local subagents without a loaded model record request one projection refresh; external subagents and subagents with no recorded model add no empty line. On DSH 0.3.x/0.4.x this rides the host's keyed hover-details slot; on DSH 0.2.3-alpha.x, whose hover card is the shared `PanelDetails` factory with no Session id, the plugin pairs the hovered tree row with its catalog entry and appends the line to the open card.

The model name comes from each subagent session's `modelSelection` projection, which the Harness records durably, so it shows what the subagent actually runs with rather than what a parent was asked for.

## Install

Requires DeepSeek Harness `0.2.2-rc.1` through `0.4.x`. On 0.4.x the host no
longer declares the subagent footer slot, so that seat's contribution simply
never mounts — the header-actions seat covers the same panels there.

- **Published package**: open **Plugins** in the Web sidebar, choose **Add plugin**, and enter [`@hukj/dsh-subagent-model-tags`](https://www.npmjs.com/package/@hukj/dsh-subagent-model-tags). The Plugin Manager picks the registry through its own configuration and falls back through the configured registries.
- **Local development**: enter the absolute path of this directory in the same dialog.

Then enable the bundle if it is switched off. The change takes effect after a page refresh.

## Limitations

- The model name is injected as text into the panel's rendered rows, so a future DSH panel change can silently stop it. The plugin writes a name onto a row only when it can pair every rendered row against a catalog it knows (the conversation's own or an ancestor's) and verify each paired row's displayed label; a panel that verifies against nothing stays untouched instead of showing a wrong model.
- Two catalogs with identical row labels in the same order could still cross-match; in practice that requires two identical agent sets on the same chain.
- The panel width is raised through the host's `--dsh-subagent-menu-width` variable; if the host restructures the panel, the width rule may stop applying.
- The badge-line right alignment and the metrics-column normalization rely on the row's flex layout and a measured 7px column gap; a host restyle can end the normalization, leaving the columns at their natural widths and the badges out of line.
- The composer label rides the public `conversation.input.right` slot; on DSH 0.3.x/0.4.x the Session-panel hover line rides `conversation.session.panel.activity.item.details`. On DSH 0.2.3-alpha.x it is injected into the host's `[data-session-panel-details]` card by structural row pairing, so a host change to that card or row DOM can stop it; a card whose title does not match the paired row is left untouched. On older hosts without the Session panel's Subagents hover card, the hover line stays absent while the badges and the composer label keep working. These contributions are read-only and replace nothing.
- Diagnostics: with a panel open, run `__subagentModelsDebug()` in the page console to see what the last syncs paired, why a candidate root was rejected, and the last label render (`debug.label`).

## Files

| File | Role |
|---|---|
| `client.js` | Web client module: panel widening, the composer model label, Session-panel hover model lines, and the invisible seats that write model names |
| `index.js` | Inert Host entry |
| `cordis.patch.yml` | Bundle patch inserting the plugin row |
| `locale/*.json` | Plugin display metadata in eight languages |
| `docs/DETAIL.md`, `docs/preview.svg` | Detail page image |
| `docs/images/*.png` | README screenshots |
| `screenshots.json` | Screenshot list for plugin storefronts |
| `assets/icon-180.png` | Raster icon for plugin storefronts |
| `icon.svg` | Plugin icon |

## Development

The self-check loads the client module with a stub module loader, runs its factory, exercises every slot registration, renders the components, and executes the effect bodies against a minimal fake DOM — including a panel sync where an equal-count wrong catalog root must be rejected by label verification, the composer label's hiding rules, the Session-panel hover details' exact Session-ID mapping, one-shot refresh, and external hiding rules, and the DSH 0.2.3 hover-card fallback (row pairing, injected line placement, pointer fallback, and staying off beside the native slot).

```sh
node test/selftest.cjs
```

It is not part of the published package.

## Releasing

Publishing is automated, and the **version tag is the single source of truth**. Two entry points share one pipeline:

- **Releases page (recommended)**: Releases → Draft a new release → tag `vX.Y.Z` → Publish release
- **Actions tab**: Actions → Release → Run workflow → enter the version, or leave it empty for an automatic patch bump (the workflow creates the tag and the Release itself)

Either way the workflow writes that version into `package.json`, commits the bump to `main`, points the tag at that commit — so the tagged tree is exactly what gets published, the shape `npm version` produces — runs the self-check, and publishes to npm with provenance through Trusted Publishing (OIDC, no stored token, no approval step). A version older than the published one is refused; an already-published version is skipped.

No local version bump is needed; the tag is the version. The workflow's trusted-publisher connection allows the direct `npm publish` action. A connection that only allows `npm stage publish` (the default for connections created after 2026-09-03) fails with `403 OIDC permission denied`; connections cannot be edited, so delete and recreate it with direct publish allowed. `CI` runs the self-check on every push to `main` and on pull requests.

[RELEASING.md](RELEASING.md) records the npm account state, the trusted-publisher setup, and the plugin-catalog submission for future releases.

## License

MIT
