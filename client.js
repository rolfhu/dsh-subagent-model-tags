window.__ModuleLoader__.load({
  id: '@hukj/dsh-subagent-model-tags',
  factory(require) {
    const React = require('react');

    const BADGE_MARK = 'data-subagent-model-badge';

    let sessionsService = null;
    let lastDebug = null;
    let remoteFace = null;
    // True while the host declares the 0.3+/0.4 keyed hover-details slot.
    // Older hosts (0.2.3) have no such slot and use the DOM fallback below.
    let nativeHoverSlotActive = false;

    /** Badge text for one recorded model selection; null when nothing is recorded. */
    function modelText(selection) {
      if (selection === null || selection === undefined) return null;
      if (typeof selection.model !== 'string' || selection.model === '') return null;
      const prefix = typeof selection.provider === 'string' && selection.provider !== ''
        ? selection.provider + '/'
        : '';
      const route = prefix + selection.model;
      return typeof selection.reasoningEffort === 'string' && selection.reasoningEffort !== ''
        ? route + ' · ' + selection.reasoningEffort
        : route;
    }

    /**
     * Compact display name for the subagent-window model label: the last path
     * segment of the model id, with no length cap — the row clips an
     * overlong name with its own CSS ellipsis. Null when unavailable.
     */
    function shortModelName(model) {
      if (typeof model !== 'string' || model === '') return null;
      const cut = model.lastIndexOf('/');
      const name = cut >= 0 ? model.slice(cut + 1) : model;
      return name === '' ? null : name;
    }

    /**
     * Map every catalog child's session id to its badge text.
     * A value of null means the child is known but has no recorded model yet.
     */
    function modelMapOf(projections) {
      const map = new Map();
      if (projections === null || typeof projections !== 'object') return map;
      for (const snapshot of Object.values(projections)) {
        const entries = snapshot && snapshot.values ? snapshot.values.subagentCatalog : undefined;
        if (!Array.isArray(entries)) continue;
        for (const entry of entries) {
          const child = projections[entry.id];
          const selection = child && child.values ? child.values.modelSelection : undefined;
          const chosen = (selection && (selection.next || selection.lastUsed)) || null;
          map.set(entry.id, modelText(chosen));
        }
      }
      return map;
    }

    /** Whether a Session-panel activity id names an external catalog leaf. */
    function isExternalSubagent(projections, sessionId) {
      if (projections === null || typeof projections !== 'object') return false;
      for (const snapshot of Object.values(projections)) {
        const entries = snapshot && snapshot.values ? snapshot.values.subagentCatalog : undefined;
        if (!Array.isArray(entries)) continue;
        for (const entry of entries) {
          if (entry.id === sessionId) return entry.mode === 'external';
        }
      }
      return false;
    }

    /**
     * Pair each rendered row with its catalog entry by walking the panel's tree
     * structure in order, recursing through rendered (expanded) groups. Every
     * nesting level pairs by position, so no displayed-text matching is needed.
     */
    function collectRows(container, entries, projections, out) {
      if (!Array.isArray(entries) || entries.length === 0) return;
      // A node may be the row itself or a wrapper around it (0.2.3's dense
      // Session panel wraps each row in a HoverCard anchor span).
      const ownRow = element => element.getAttribute('role') === 'treeitem'
        ? element
        : element.querySelector('[role="treeitem"]');
      const nodes = Array.from(container.children).filter(element => ownRow(element) !== null);
      let index = 0;
      for (const entry of entries) {
        const node = nodes[index++];
        if (node === undefined) break;
        const row = ownRow(node);
        if (row === null) break;
        out.push([row, entry]);
        const group = node.querySelector(':scope > [role="group"]');
        if (group !== null) {
          const child = projections[entry.id];
          collectRows(
            group,
            child && child.values ? child.values.subagentCatalog : undefined,
            projections,
            out,
          );
        }
      }
    }

    /**
     * Place or update one row's model badge on the row's name line: inside the
     * secondary name span when the row shows a description, else inside the
     * label span. Appends after the line's text; never inserts between the
     * host's own React children. The line is turned into a flex row so the
     * text keeps the left edge and the badge pins to the line's right edge,
     * aligning into one column across rows.
     */
    function applyBadge(row, text) {
      const area = row.querySelector(':scope > div');
      if (area === null) return;
      const content = area.children[1];
      if (!content || content.tagName !== 'SPAN') return;
      const label = content.firstElementChild;
      if (!label || label.tagName !== 'SPAN') return;
      const line = label.nextElementSibling !== null && label.nextElementSibling.tagName === 'SPAN'
        ? label.nextElementSibling
        : label;
      if (text === undefined) {
        const stale = content.querySelector(':scope > [' + BADGE_MARK + ']');
        if (stale !== null) stale.remove();
        line.style.display = '';
        line.style.alignItems = '';
        line.style.justifyContent = '';
        return;
      }
      const shown = text === null ? '—' : text;
      let badge = line.querySelector(':scope > [' + BADGE_MARK + ']');
      if (badge === null) {
        badge = document.createElement('span');
        badge.setAttribute(BADGE_MARK, 'true');
        badge.setAttribute('aria-hidden', 'true');
        badge.style.cssText = 'flex:none;padding:0 6px;'
          + 'border-radius:999px;background:var(--dsw-alias-interactive-bg-hover);'
          + 'color:var(--dsw-alias-label-tertiary);font-size:10px;line-height:15px;'
          + 'font-weight:400;white-space:nowrap;';
        line.appendChild(badge);
      }
      // The badge's line: text on the left edge, badge pinned to the right edge.
      line.style.display = 'flex';
      line.style.alignItems = 'center';
      line.style.justifyContent = 'space-between';
      if (text === null) badge.removeAttribute('title');
      else badge.setAttribute('title', text);
      if (badge.textContent !== shown) badge.textContent = shown;
    }

    /**
     * The widest metrics column the badges still align behind: sub-hour
     * durations and token counts stay under this in every supported locale,
     * while a longer outlier keeps its own width — its badge drifts left of
     * the others, which is accepted.
     */
    const METRICS_ALIGN_MAX = 84;

    /**
     * The row's metrics column: the middle span between the content column and
     * the trailing sidebar column — recognized by its inner metric spans, which
     * a sidebar wrapper (a button or a check glyph) never has — or null when
     * the row shows no measures.
     */
    function metricsElementOf(row) {
      const area = row.querySelector(':scope > div');
      if (area === null) return null;
      const content = area.children[1];
      if (!content || content.tagName !== 'SPAN') return null;
      const metrics = content.nextElementSibling;
      if (!metrics || metrics.tagName !== 'SPAN' || metrics.nextElementSibling === null) {
        return null;
      }
      for (const child of metrics.children) {
        if (child.tagName === 'SPAN') return metrics;
      }
      return null;
    }

    /**
     * Give every paired row's metrics column one width — the widest that
     * stays under METRICS_ALIGN_MAX — so the right-aligned badges line up
     * across rows however long each duration text is. A row without measures
     * reserves the same width on its content column instead (the clickarea's
     * 7px gap plus the column). An outlier column wider than the cap keeps
     * its natural width, so its badge stays out of line.
     */
    function alignMetricsColumns(rows) {
      const paired = [];
      for (const row of rows) {
        const area = row.querySelector(':scope > div');
        if (area === null) continue;
        const content = area.children[1];
        if (!content || content.tagName !== 'SPAN') continue;
        const metrics = metricsElementOf(row);
        if (metrics !== null && typeof metrics.getBoundingClientRect !== 'function') continue;
        content.style.paddingRight = '';
        if (metrics !== null) metrics.style.minWidth = '';
        paired.push({ content, metrics });
      }
      if (paired.length < 2) return;
      let target = 0;
      for (const { metrics } of paired) {
        if (metrics === null) continue;
        const width = metrics.getBoundingClientRect().width;
        if (width > target && width <= METRICS_ALIGN_MAX) target = width;
      }
      if (target === 0) return;
      for (const { content, metrics } of paired) {
        if (metrics !== null) metrics.style.minWidth = target + 'px';
        else content.style.paddingRight = (target + 7) + 'px';
      }
    }

    /** The displayed primary label a catalog entry renders on its row. */
    function expectedLabel(entry, summaries) {
      const summary = summaries ? summaries[entry.id] : undefined;
      const name = entry.mode === 'continuable' || entry.mode === 'external'
        ? entry.name || entry.id
        : entry.id;
      return entry.label || (summary && summary.title) || name;
    }

    /** The row's displayed primary label text, or null when unavailable. */
    function rowLabel(row) {
      const area = row.querySelector(':scope > div');
      if (area === null) return null;
      const content = area.children[1];
      if (!content || content.tagName !== 'SPAN') return null;
      const label = content.firstElementChild;
      if (!label || label.tagName !== 'SPAN') return null;
      const textNode = label.firstChild;
      if (!textNode || textNode.nodeType !== 3) return null;
      return String(textNode.textContent || '').trim();
    }

    /**
     * Sync the panel we are mounted in by structural row/entry pairing against
     * its known root session's catalog. The root is known, so no verification
     * is needed here; the pairing is positional and complete.
     */
    function syncHomePanel(panel, rootEntries, projections, models) {
      const pairs = [];
      const tree = panel.querySelector('[role="tree"]');
      if (tree !== null) collectRows(tree, rootEntries, projections, pairs);
      for (const [row, entry] of pairs) {
        applyBadge(row, models.get(entry.id));
      }
      alignMetricsColumns(pairs.map(([row]) => row));
      return pairs;
    }

    /**
     * Sync a panel whose seat we are not mounted in: try structural pairing
     * against each candidate root session's catalog; accept a candidate only
     * when it pairs every rendered row AND each paired row's displayed label
     * equals its entry's expected label. When no candidate verifies, the panel
     * is left alone rather than badged with guesses, and the failed attempts
     * are reported for diagnosis.
     */
    function pairRows(panel, candidateRoots, projections, summaries) {
      const rows = Array.from(panel.querySelectorAll('[role="treeitem"]'));
      if (rows.length === 0) return null;
      const rowLabels = rows.map(row => rowLabel(row));
      const tree = panel.querySelector('[role="tree"]');
      const attempts = [];
      if (tree === null) {
        return { rootId: null, pairs: [], attempts: [{ reason: 'no-tree', rows: rows.length }] };
      }
      for (const rootId of candidateRoots) {
        const snapshot = projections ? projections[rootId] : undefined;
        const entries = snapshot && snapshot.values ? snapshot.values.subagentCatalog : undefined;
        const pairs = [];
        collectRows(tree, entries, projections, pairs);
        if (pairs.length !== rows.length) {
          attempts.push({ rootId, reason: 'count', rows: rows.length, paired: pairs.length,
            rowLabels: rowLabels.slice(0, 12) });
          continue;
        }
        const mismatch = pairs.find(([row, entry]) => rowLabel(row) !== expectedLabel(entry, summaries));
        if (mismatch !== undefined) {
          attempts.push({ rootId, reason: 'label', rows: rows.length,
            rowLabel: rowLabel(mismatch[0]),
            expectedLabel: expectedLabel(mismatch[1], summaries),
            entryId: mismatch[1].id, entryName: mismatch[1].name || null });
          continue;
        }
        return { rootId, pairs, attempts };
      }
      return { rootId: null, pairs: [], attempts };
    }

    function syncForeignPanel(panel, candidateRoots, projections, summaries, models) {
      const result = pairRows(panel, candidateRoots, projections, summaries);
      if (result === null || result.rootId === null) return result;
      for (const [row, entry] of result.pairs) applyBadge(row, models.get(entry.id));
      alignMetricsColumns(result.pairs.map(([row]) => row));
      return result;
    }

    /** Pull missing model selections for visible paired rows. */
    function refreshMissing(pairs, projections) {
      if (sessionsService === null) return;
      for (const [, entry] of pairs) {
        // External tasks have no local Session to refresh.
        if (entry.mode === 'external') continue;
        const child = projections ? projections[entry.id] : undefined;
        if (child && child.values && child.values.modelSelection) continue;
        Promise.resolve(sessionsService.refreshProjections(entry.id)).catch(() => {});
      }
    }

    /** Inline style property, with a raw style-attribute fallback for CSS anchor names. */
    function inlineStyleValue(element, camel, css) {
      if (!element || !element.style) return '';
      if (typeof element.style[camel] === 'string' && element.style[camel] !== '') return element.style[camel];
      const attr = typeof element.getAttribute === 'function' ? element.getAttribute('style') : null;
      if (typeof attr !== 'string') return '';
      const match = attr.match(new RegExp('(?:^|;)\\s*' + css + '\\s*:\\s*([^;]+)'));
      return match ? match[1].trim() : '';
    }

    /**
     * The tree row a hover card belongs to. 0.2.3's HoverCard links its card
     * to the row's wrapper through a CSS anchor name; when that metadata is
     * absent, fall back to the row last entered by the pointer.
     */
    function rowForHoverCard(card, section, hoveredRow) {
      const cardDiv = card.parentElement;
      const anchor = cardDiv ? inlineStyleValue(cardDiv, 'positionAnchor', 'position-anchor') : '';
      if (anchor !== '') {
        for (const row of Array.from(section.querySelectorAll('[role="treeitem"]'))) {
          const wrapper = row.parentElement;
          const name = wrapper ? inlineStyleValue(wrapper, 'anchorName', 'anchor-name') : '';
          if (name === anchor) return row;
        }
      }
      if (hoveredRow !== null && typeof hoveredRow.closest === 'function'
        && hoveredRow.closest('[data-session-panel-section="subagents"]') === section) {
        return hoveredRow;
      }
      return null;
    }

    /** Direct child of the hover card that holds the usage facts, or null. */
    function hoverFactsOf(card) {
      for (const child of card.children) {
        if (child.nodeType !== 1 || typeof child.querySelector !== 'function') continue;
        if (child.querySelector('[data-fact]') !== null) return child;
      }
      return null;
    }

    /**
     * Add, update, or remove the injected model line on a 0.2.3 hover card.
     * Undefined (unpaired) and null (no recorded model) leave no line behind.
     */
    function applyHoverModel(card, text) {
      const existing = card.querySelector('[data-subagent-model-hover]');
      if (text === undefined || text === null) {
        if (existing !== null) existing.remove();
        return;
      }
      let line = existing;
      if (line === null) {
        line = document.createElement('div');
        line.setAttribute('data-subagent-model-hover', 'true');
        line.style.cssText = 'color:var(--dsw-alias-hovercard-label-secondary,var(--dsw-alias-label-secondary));'
          + 'font-size:12px;line-height:16px;overflow-wrap:anywhere;';
        card.insertBefore(line, hoverFactsOf(card));
      }
      if (line.textContent !== text) line.textContent = text;
    }

    /**
     * DSH 0.2.3 fallback: its Session panel renders the Subagents section as
     * a dense CatalogTree whose hover card is the shared PanelDetails factory,
     * which carries no Session id. Pair the rendered rows with the known
     * catalog (label-verified, like the header badges), then add the hovered
     * row's model route to the open card. Disabled wherever the native keyed
     * slot exists.
     */
    function legacyRowMatches(row, entry, summaries) {
      const label = rowLabel(row);
      if (label === null || label !== expectedLabel(entry, summaries)) return false;
      const aria = typeof row.getAttribute === 'function' ? row.getAttribute('aria-label') : null;
      if (typeof aria !== 'string' || aria === '') return true;
      const summary = summaries ? summaries[entry.id] : undefined;
      const hasDescription = Boolean(entry.label || (summary && summary.title));
      if (!hasDescription) return true;
      // With two identical descriptions, the host's aria-label carries the
      // agent name (unique among siblings) between the title and the mode.
      const name = entry.mode === 'continuable' || entry.mode === 'external'
        ? (entry.name || entry.id)
        : entry.id;
      return aria.startsWith(label + ' ' + name + ' ') || aria === label + ' ' + name;
    }

    /**
     * Pair the rows of a 0.2.3 Session panel's Subagents tree with their
     * catalog entries by displayed label instead of position: the host sorts
     * rows by activity and update time, not in catalog order. Nested groups
     * are matched against the parent entry's own catalog.
     */
    function pairLegacyRows(section, candidateRoots, projections, summaries) {
      const tree = section.querySelector('[role="tree"]');
      if (tree === null) return null;
      const rows = Array.from(section.querySelectorAll('[role="treeitem"]'));
      if (rows.length === 0) return null;
      const ownRow = element => element.getAttribute('role') === 'treeitem'
        ? element
        : element.querySelector('[role="treeitem"]');
      const visit = (container, entries, pairs) => {
        if (!Array.isArray(entries) || entries.length === 0) return false;
        const nodes = Array.from(container.children).filter(element => ownRow(element) !== null);
        const used = new Set();
        for (const node of nodes) {
          const row = ownRow(node);
          if (row === null) return false;
          const label = rowLabel(row);
          if (label === null) return false;
          let matches = entries.filter(entry => !used.has(entry.id) && label === expectedLabel(entry, summaries));
          if (matches.length === 0) return false;
          if (matches.length > 1) {
            const byAria = matches.filter(entry => legacyRowMatches(row, entry, summaries));
            if (byAria.length !== 1) return false;
            matches = byAria;
          }
          const entry = matches[0];
          used.add(entry.id);
          pairs.push([row, entry]);
          const group = node.querySelector(':scope > [role="group"]');
          if (group !== null) {
            const child = projections ? projections[entry.id] : undefined;
            const childEntries = child && child.values ? child.values.subagentCatalog : undefined;
            if (!visit(group, childEntries, pairs)) return false;
          }
        }
        return true;
      };
      for (const rootId of candidateRoots) {
        const snapshot = projections ? projections[rootId] : undefined;
        const entries = snapshot && snapshot.values ? snapshot.values.subagentCatalog : undefined;
        const pairs = [];
        if (!visit(tree, entries, pairs)) continue;
        if (pairs.length !== rows.length) continue;
        return { rootId, pairs };
      }
      return null;
    }

    function syncLegacyHoverCards(candidateRoots, projections, summaries, models, hoveredRow, refreshPairs) {
      if (nativeHoverSlotActive) return [];
      const sections = Array.from(document.querySelectorAll('[data-session-panel-section="subagents"]'));
      const applied = [];
      for (const section of sections) {
        const result = pairLegacyRows(section, candidateRoots, projections, summaries);
        if (result === null) continue;
        refreshPairs(result.pairs);
        const cards = Array.from(document.querySelectorAll('[data-session-panel-details]'));
        for (const card of cards) {
          const row = rowForHoverCard(card, section, hoveredRow);
          if (row === null) continue;
          const pair = result.pairs.find(([candidate]) => candidate === row);
          if (pair === undefined) continue;
          const [, entry] = pair;
          const title = card.firstElementChild;
          // Guard against another section's card: its title must be this row's.
          if (title === null || String(title.textContent || '').trim() !== expectedLabel(entry, summaries)) {
            continue;
          }
          applyHoverModel(card, models.get(entry.id));
          applied.push({
            id: entry.id,
            model: models.get(entry.id) === undefined ? 'unmapped' : models.get(entry.id),
          });
        }
      }
      return applied;
    }

    /**
     * Root-panel footer seat: mounts only while the root session's subagent
     * panel is open and badges that panel's rows by structural pairing.
     */
    function SubagentModels(props) {
      const anchor = React.useRef(null);
      const useSessions = props.useSessions;
      const projections = useSessions ? useSessions(state => state.projectionsBySession) : undefined;
      const rootEntries = projections && projections[props.sessionId] && projections[props.sessionId].values
        ? projections[props.sessionId].values.subagentCatalog
        : undefined;
      const models = React.useMemo(() => modelMapOf(projections), [projections]);
      React.useEffect(() => {
        const anchorElement = anchor.current;
        if (anchorElement === null || models.size === 0) return undefined;
        const home = anchorElement.closest('[data-subagent-panel]');
        if (home === null) return undefined;
        const sync = () => syncHomePanel(home, rootEntries, projections, models);
        const pairs = sync();
        lastDebug = { ...lastDebug, home: {
          rootSessionId: props.sessionId,
          pairedRows: pairs.map(([, entry]) => ({
            id: entry.id,
            name: entry.name || null,
            model: models.get(entry.id) === undefined ? 'unmapped' : models.get(entry.id),
          })),
        } };
        refreshMissing(pairs, projections);
        const observer = new MutationObserver(sync);
        observer.observe(home, { childList: true, subtree: true, characterData: true });
        return () => observer.disconnect();
      }, [models, rootEntries, projections]);
      return React.createElement('span', { ref: anchor, hidden: true });
    }

    /**
     * Always-mounted header-actions seat: renders in every session header (root
     * and subagent conversations), so it covers every subagent panel. Badges a
     * panel only when one of its candidate root sessions (this conversation's
     * own and its parent's catalogs) verifies against every rendered row; a
     * panel that verifies against nothing stays untouched.
     */
    function SubagentModelsHeader(props) {
      const useSessions = props.useSessions;
      const useSession = props.useSession;
      const projections = useSessions ? useSessions(state => state.projectionsBySession) : undefined;
      const summaries = useSessions ? useSessions(state => state.byId) : undefined;
      const address = useSession
        ? useSession(session => (session.subagent && session.subagent.address) || null)
        : null;
      const models = React.useMemo(() => modelMapOf(projections), [projections]);
      const candidateRoots = React.useMemo(() => {
        /** The parent of a subagent session, from summaries or loaded catalogs. */
        const parentOf = (sid) => {
          const summary = summaries ? summaries[sid] : undefined;
          if (summary && summary.origin === 'subagent' && summary.parentId) return summary.parentId;
          if (projections) {
            for (const id of Object.keys(projections)) {
              const entries = projections[id] && projections[id].values
                ? projections[id].values.subagentCatalog
                : undefined;
              if (Array.isArray(entries) && entries.some(one => one.id === sid)) return id;
            }
          }
          return null;
        };
        const roots = [];
        const seen = new Set();
        const add = (id) => { if (id && !seen.has(id)) { seen.add(id); roots.push(id); } };
        // Panels in this header can root at the current session or at any
        // ancestor's catalog, so every ancestor must be a candidate.
        add(props.sessionId);
        let cursor = address !== null && address.parentSessionId
          ? address.parentSessionId
          : parentOf(props.sessionId);
        for (let guard = 0; cursor !== null && guard < 16; guard++) {
          add(cursor);
          cursor = parentOf(cursor);
        }
        return roots;
      }, [props.sessionId, address, summaries, projections]);
      React.useEffect(() => {
        let hoveredRow = null;
        const refreshed = new Set();
        const refreshPairs = (pairs) => {
          const pending = pairs.filter(([, entry]) => !refreshed.has(entry.id));
          for (const [, entry] of pending) refreshed.add(entry.id);
          refreshMissing(pending, projections);
        };
        const sync = () => {
          const allPairs = [];
          const matchedRoots = [];
          const panelReports = [];
          const panels = Array.from(document.querySelectorAll('[data-subagent-panel]'));
          for (const panel of panels) {
            const result = syncForeignPanel(panel, candidateRoots, projections, summaries, models);
            if (result === null) {
              matchedRoots.push('empty');
              panelReports.push({ matchedRoot: 'empty', attempts: [] });
              continue;
            }
            matchedRoots.push(result.rootId);
            panelReports.push({ matchedRoot: result.rootId, attempts: result.attempts });
            for (const pair of result.pairs) allPairs.push(pair);
          }
          const legacyHover = syncLegacyHoverCards(
            candidateRoots, projections, summaries, models, hoveredRow, refreshPairs,
          );
          return { panels: panels.length, matchedRoots, panelReports, pairs: allPairs, legacyHover };
        };
        const result = sync();
        lastDebug = { ...lastDebug, lineage: {
          sessionId: props.sessionId,
          candidateRoots,
          panels: result.panels,
          matchedRoots: result.matchedRoots,
          panelReports: result.panelReports,
          legacyHover: result.legacyHover,
          pairedRows: result.pairs.map(([, entry]) => ({
            id: entry.id,
            name: entry.name || null,
            model: models.get(entry.id) === undefined ? 'unmapped' : models.get(entry.id),
          })),
        } };
        refreshPairs(result.pairs);
        const onPointerOver = (event) => {
          const target = event && event.target;
          if (!target || typeof target.closest !== 'function') return;
          const row = target.closest('[role="treeitem"]');
          if (row === null || row.closest('[data-session-panel-section="subagents"]') === null) return;
          hoveredRow = row;
          sync();
        };
        if (typeof document.addEventListener === 'function') {
          document.addEventListener('pointerover', onPointerOver, true);
        }
        const observer = new MutationObserver(() => { sync(); });
        observer.observe(document.body, { childList: true, subtree: true, characterData: true });
        return () => {
          observer.disconnect();
          if (typeof document.removeEventListener === 'function') {
            document.removeEventListener('pointerover', onPointerOver, true);
          }
        };
      }, [models, candidateRoots, projections]);
      return null;
    }

    /**
     * Whether the host's own model selector covers continuable subagents:
     * hosts from 0.2.3-alpha.3 expose the subagents model-selection Remote
     * face that their selector submits through. Older hosts have no such
     * face, so there the label below stays the only model display a subagent
     * conversation gets.
     */
    function nativeSubagentSelection() {
      return remoteFace !== null && remoteFace.subagents !== undefined
        && typeof remoteFace.subagents.selectModelByUser === 'function';
    }

    /**
     * Composer tool-row seat: in a subagent conversation, shows a read-only
     * model label where the model selector would sit. A host that already
     * gives continuable subagents their own selector (detected through the
     * Remote face that selector submits through) gets no label for them —
     * one-shot and unknown subagents stay uncovered there, so for them the
     * label is the only model display. The label shows the model's last path
     * segment — no JS length cap, the row's own CSS ellipsis clips an
     * overlong name — with the full `provider/model · reasoning effort` route
     * on hover. Renders nothing in the root session, whose selector stays
     * untouched, and nothing without a recorded selection.
     */
    function SubagentModelLabel(props) {
      const useSession = props.useSession;
      const useProjection = props.useProjection;
      const address = useSession
        ? useSession(session => (session.subagent && session.subagent.address) || null)
        : null;
      const selection = useProjection ? useProjection('modelSelection') : undefined;
      const chosen = (selection && (selection.next || selection.lastUsed)) || null;
      const full = chosen === null ? null : modelText(chosen);
      const short = chosen === null ? null : shortModelName(chosen.model);
      // Where the host's own selector covers this conversation, it already
      // shows the model: a second label would only duplicate it.
      const covered = address !== null && address.mode === 'continuable' && nativeSubagentSelection();
      React.useEffect(() => {
        if (address !== null && chosen === null && sessionsService !== null
          && typeof props.sessionId === 'string') {
          Promise.resolve(sessionsService.refreshProjections(props.sessionId)).catch(() => {});
        }
        if (address !== null && full !== null && short !== null && !covered) {
          lastDebug = { ...lastDebug, label: {
            sessionId: typeof props.sessionId === 'string' ? props.sessionId : null,
            model: full,
            shown: short,
          } };
        }
        return () => {};
      }, [address, chosen, full, short, covered, props.sessionId]);
      if (address === null || full === null || short === null || covered) return null;
      return React.createElement('span', {
        'data-subagent-model-label': 'true',
        title: full,
        style: {
          whiteSpace: 'nowrap',
          maxWidth: '220px',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          color: 'var(--dsw-alias-label-secondary)',
          fontSize: '12px',
          lineHeight: '20px',
          padding: '0 4px',
        },
      }, short);
    }

    /**
     * Session-panel hover body for one subagent activity. The owner supplies
     * the exact child Session id as itemId, so no DOM or label pairing is
     * involved. The host keeps its title, status, descriptions, and usage;
     * this adds only the full model route between descriptions and usage.
     */
    function SubagentActivityModelDetails(props) {
      const useSessions = props.useSessions;
      const itemId = props.itemId;
      const selection = useSessions ? useSessions(state => {
        const child = state.projectionsBySession[itemId];
        return child && child.values ? child.values.modelSelection : undefined;
      }) : undefined;
      const external = useSessions
        ? useSessions(state => isExternalSubagent(state.projectionsBySession, itemId))
        : false;
      const chosen = (selection && (selection.next || selection.lastUsed)) || null;
      const full = modelText(chosen);
      React.useEffect(() => {
        if (!external && full === null && sessionsService !== null && typeof itemId === 'string') {
          Promise.resolve(sessionsService.refreshProjections(itemId)).catch(() => {});
        }
        return () => {};
      }, [external, full, itemId]);
      // An external task has no local session; gate the mode directly so a
      // future host that records a selection for one still shows nothing.
      if (external || full === null) return null;
      return React.createElement('div', {
        'data-subagent-model-hover': 'true',
        style: {
          color: 'var(--dsw-alias-label-secondary)',
          fontSize: '12px',
          lineHeight: '16px',
          overflowWrap: 'anywhere',
        },
      }, full);
    }

    return {
      inject: ['slots', 'sessions'],
      apply(ctx) {
        sessionsService = ctx.sessions;
        window.__subagentModelsDebug = () => lastDebug;
        ctx.inject(['remote'], (scope) => {
          scope.effect(() => {
            remoteFace = scope.remote;
            return () => { remoteFace = null; };
          }, 'subagent-model: host selector probe');
        });
        ctx.effect(() => {
          const style = document.createElement('style');
          style.textContent = '[data-subagent-panel][role="dialog"]'
            + '{--dsh-subagent-menu-width:min(460px,calc(100vw - 32px));}';
          document.head.appendChild(style);
          return () => style.remove();
        }, 'subagent-models: panel width');
        ctx.slots.inject('conversation.session.header.actions.subagent.footer', () => ctx.slots.register({
          name: 'conversation.session.header.actions.subagent.footer',
          id: 'subagent-models',
        }, SubagentModels));
        ctx.slots.inject('conversation.session.header.actions', () => ctx.slots.register({
          name: 'conversation.session.header.actions',
          id: 'subagent-models',
          order: 15,
        }, SubagentModelsHeader));
        ctx.slots.inject('conversation.input.right', () => ctx.slots.register({
          name: 'conversation.input.right',
          id: 'subagent-model',
          order: 0,
        }, SubagentModelLabel));
        ctx.slots.inject('conversation.session.panel.activity.item.details', () => {
          nativeHoverSlotActive = true;
          const dispose = ctx.slots.register({
            name: 'conversation.session.panel.activity.item.details',
            key: 'subagents',
          }, SubagentActivityModelDetails);
          return () => {
            nativeHoverSlotActive = false;
            if (typeof dispose === 'function') dispose();
          };
        });
      },
    };
  },
});
