/**
 * SimpleStory inventory/stats HUD (CUL-295).
 *
 * Shared helper used by both the exported player (mounted in the nav) and the
 * studio preview (mounted as a floating panel). Player chrome — uses `--ds-*`
 * tokens via CSS classes; no editor (`--studio-*`) styling. CSP-safe:
 * createElement/textContent only, no eval/innerHTML of dynamic strings.
 *
 * `describeRows(tracked, engine)` is the pure, testable core; `mount` is the
 * thin DOM wrapper (verified in the browser smoke).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.SimpleStoryHud = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function describeRows(tracked, engine) {
    return (tracked || []).map((t) => {
      const raw = engine.getVariable(t.key, 0);
      const num = typeof raw === 'number' ? raw : Number(raw) || 0;
      const owned = !!raw && raw !== 0 && raw !== '0';
      let text;
      if (t.type === 'item') {
        text = num > 1 ? `${t.label} ×${num}` : t.label;
      } else {
        text = `${t.label}: ${raw === undefined || raw === null ? 0 : raw}`;
      }
      return { key: t.key, label: t.label, type: t.type, value: raw, owned, text };
    });
  }

  function mount(host, opts) {
    const tracked = (opts && opts.tracked) || [];
    const engine = opts && opts.engine;
    if (!host || !engine || !tracked.length) return null;
    const floating = !!(opts && opts.floating);

    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'ss-hud-toggle' + (floating ? ' ss-hud-toggle--floating' : ' nav-btn');
    toggle.setAttribute('aria-label', 'Inventory & stats');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.title = 'Inventory & stats';
    toggle.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20">'
      + '<path fill="currentColor" d="M18 6h-2c0-2.21-1.79-4-4-4S8 3.79 8 6H6c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zm-6-2c1.1 0 2 .9 2 2h-4c0-1.1.9-2 2-2zm0 10c-2.76 0-5-2.24-5-5h2c0 1.66 1.34 3 3 3s3-1.34 3-3h2c0 2.76-2.24 5-5 5z"/></svg>';

    const panel = document.createElement('div');
    panel.className = 'ss-hud-panel' + (floating ? ' ss-hud-panel--floating' : '');
    panel.hidden = true;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Inventory and stats');

    function refresh() {
      panel.textContent = '';
      const list = document.createElement('ul');
      list.className = 'ss-hud-list';
      const rows = describeRows(tracked, engine);
      if (!rows.length) {
        const empty = document.createElement('li');
        empty.className = 'ss-hud-row is-empty';
        empty.textContent = 'No items yet';
        list.appendChild(empty);
      } else {
        rows.forEach((r) => {
          const li = document.createElement('li');
          li.className = 'ss-hud-row ss-hud-row--' + r.type + (r.owned ? '' : ' is-empty');
          li.textContent = r.text;
          list.appendChild(li);
        });
      }
      panel.appendChild(list);
    }

    // #280: rebuild the rows on every open so a restart or a save load
    // (which replace engine.variables without onVariableChange) can't leave
    // stale numbers in the panel.
    function open() { refresh(); panel.hidden = false; toggle.setAttribute('aria-expanded', 'true'); }
    function closePanel() { panel.hidden = true; toggle.setAttribute('aria-expanded', 'false'); }

    toggle.addEventListener('click', (e) => { e.stopPropagation(); panel.hidden ? open() : closePanel(); });
    const onDocClick = (e) => { if (!panel.hidden && !panel.contains(e.target) && e.target !== toggle) closePanel(); };
    const onKey = (e) => { if (e.key === 'Escape' && !panel.hidden) closePanel(); };
    document.addEventListener('click', onDocClick);
    document.addEventListener('keydown', onKey);

    // Engine exposes a single onVariableChange callback; chain to preserve any
    // existing handler.
    const prevOnChange = engine.onVariableChange;
    engine.onVariableChange = function (k, v, vars) {
      if (typeof prevOnChange === 'function') prevOnChange(k, v, vars);
      refresh();
    };

    refresh();
    host.appendChild(toggle);
    host.appendChild(panel);

    return {
      active: true,
      refresh,
      destroy() {
        document.removeEventListener('click', onDocClick);
        document.removeEventListener('keydown', onKey);
        engine.onVariableChange = prevOnChange;
        toggle.remove();
        panel.remove();
      }
    };
  }

  return { describeRows, mount };
});
