/**
 * SimpleStory Game Engine
 * Core state management and navigation for the interactive narrative
 */

// Tiny, pure, well-distributed 32-bit PRNG. Same seed -> same sequence.
// Returns a float in [0, 1): it divides by 4294967296 (2^32), so it never
// returns exactly 1.0. That guarantee is why dice()/randint() never overflow
// the top face (e.g. Math.floor(random() * sides) stays <= sides - 1).
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class SimpleStoryEngine {
  constructor(options = {}) {
    this.pages = new Map();
    this.history = [];
    this.currentPageId = null;
    this.variables = {};
    this.visitedPages = new Set();

    // Callbacks
    this.onPageChange = options.onPageChange || (() => {});
    this.onVariableChange = options.onVariableChange || (() => {});

    // Deterministic PRNG when a seed is given (for reproducible tests / replays);
    // otherwise Math.random.
    this.random = typeof options.seed === 'number'
      ? mulberry32(options.seed >>> 0)
      : Math.random;

    // Per-story save namespace. storyId is the project's stable meta.id (passed
    // by app.js / exports); without one it falls back to a slug of the title.
    this.storyId = options.storyId || 'default';
    this._autoKey = 'ss::' + this.storyId + '::auto';
    this._indexKey = 'ss::' + this.storyId + '::slots';
    this._slotKey = (name) => 'ss::' + this.storyId + '::slot::' + name;

    // #56: set after the first failed autosave write so the "can't save"
    // notice and report fire once per session, not on every page change.
    this._saveUnavailableNotified = false;

    // Load saved state if exists
    this.loadState();
  }

  /**
   * #52: one-time carry-over of reader saves stored under the legacy
   * title-slug namespace (`ss::<slug>::*`) into a stable id namespace
   * (`ss::<id>::*`). Runs only while the id namespace is still empty, so an
   * existing id-namespace save is never overwritten, and it keeps the old
   * keys so an older build still finds its data. Returns true if anything
   * was copied.
   */
  static migrateSaves(storyId, legacySlug) {
    if (typeof SimpleStoryUtils === 'undefined' || !storyId || !legacySlug || storyId === legacySlug) return false;
    // #58: a refused copy used to be silent, so old progress disappeared with
    // no trace. Report the storage reason through the existing reporter.
    const reportFailure = (reason) => {
      if (typeof window !== 'undefined' && typeof window.hexReportError === 'function') {
        window.hexReportError(new Error('save migration failed'), { event: 'saves.migrate_failed', reason: reason || 'Error' });
      }
    };
    const read = (key) => {
      try { return SimpleStoryUtils.safeLocalStorage(key); } catch (e) { return null; }
    };
    const write = (key, value) => {
      try {
        const ok = SimpleStoryUtils.safeLocalStorage(key, value) === true;
        if (!ok) reportFailure(SimpleStoryUtils.lastStorageError || 'Error');
        return ok;
      } catch (e) {
        reportFailure((e && e.name) || 'Error');
        return false;
      }
    };
    const key = (ns, rest) => 'ss::' + ns + '::' + rest;
    // Any existing id-namespace save means already migrated (or in use).
    if (read(key(storyId, 'auto')) !== null || read(key(storyId, 'slots')) !== null) return false;
    const auto = read(key(legacySlug, 'auto'));
    const indexRaw = read(key(legacySlug, 'slots'));
    if (auto === null && indexRaw === null) return false;
    let copied = false;
    if (auto !== null && write(key(storyId, 'auto'), auto)) copied = true;
    if (indexRaw !== null && write(key(storyId, 'slots'), indexRaw)) {
      copied = true;
      try {
        const index = JSON.parse(indexRaw);
        if (Array.isArray(index)) {
          index.forEach((slot) => {
            if (!slot || !slot.name) return;
            const data = read(key(legacySlug, 'slot::' + slot.name));
            if (data !== null) write(key(storyId, 'slot::' + slot.name), data);
          });
        }
      } catch (e) {
        // Unreadable old index: the autosave may still have migrated, but the
        // saved slots could not be enumerated, so surface the failure.
        reportFailure((e && e.name) || 'Error');
      }
    }
    return copied;
  }

  // Parse one `set=` value into an assignment descriptor.
  static parseAssignment(rawValue) {
    const v = rawValue.trim();
    if (v === '') return null;
    // New form: identifier <op> expression. `=(?!=)` avoids matching `==`.
    const m = v.match(/^([A-Za-z_]\w*)\s*(\+=|-=|\*=|\/=|=(?!=))\s*([\s\S]+)$/);
    if (m) {
      return { name: m[1], op: m[2], source: m[3].trim(), kind: 'expr' };
    }
    // Looks like an assignment (identifier + operator) but is malformed (e.g. empty RHS) -> skip with a warning.
    if (/^[A-Za-z_]\w*\s*(\+=|-=|\*=|\/=|=(?!=))/.test(v)) {
      console.warn('[SimpleStory] ignored malformed assignment: ' + v);
      return null;
    }
    // Legacy form: key:value  (or bare key -> true)
    const colon = v.indexOf(':');
    if (colon === -1) return { name: v, op: '=', source: '', kind: 'literal' };
    return { name: v.slice(0, colon).trim(), op: '=', source: v.slice(colon + 1), kind: 'literal' };
  }

  /**
   * Register a page with the engine
   */
  registerPage(pageData) {
    if (!pageData.id) {
      throw new Error('Page must have an id');
    }
    this.pages.set(pageData.id, pageData);
  }

  /**
   * Register multiple pages
   */
  registerPages(pages) {
    pages.forEach(page => this.registerPage(page));
  }

  /**
   * Resolve a `random:idA,idB*weight,idC` target to a single chosen page id
   * using this.random(). Returns the original string unchanged if it isn't a
   * random target. Warns and returns the raw string if the list is unusable.
   */
  resolveRandomTarget(target) {
    if (typeof target !== 'string' || !target.startsWith('random:')) return target;
    const opts = target.slice('random:'.length).split(',').map((part) => {
      const star = part.lastIndexOf('*');
      if (star === -1) return { id: part.trim(), weight: 1 };
      const id = part.slice(0, star).trim();
      const w = Number(part.slice(star + 1));
      return { id, weight: isNaN(w) || w < 0 ? 1 : w };
    }).filter((o) => o.id !== '');
    const total = opts.reduce((sum, o) => sum + o.weight, 0);
    if (opts.length === 0 || total <= 0) {
      console.warn('[SimpleStory] unusable random target: ' + target);
      return target;
    }
    let r = this.random() * total;
    for (const o of opts) { r -= o.weight; if (r < 0) return o.id; }
    return opts[opts.length - 1].id; // float-rounding fallback
  }

  /**
   * Navigate to a specific page
   */
  goTo(pageId, options = {}) {
    pageId = this.resolveRandomTarget(pageId);
    const page = this.pages.get(pageId);
    if (!page) {
      console.error(`Page not found: ${pageId}`);
      return false;
    }

    // Handle variable setting / assignments from link params
    if (options.assignments) {
      this.applyAssignments(options.assignments);
    } else if (options.setVariables) {
      // Back-compat: plain {key: value} map
      Object.entries(options.setVariables).forEach(([key, value]) => {
        this.setVariable(key, value);
      });
    }

    // Apply page's set variables
    if (page.frontmatter?.set) {
      Object.entries(page.frontmatter.set).forEach(([key, value]) => {
        // Only set if not already defined (defaults)
        if (this.variables[key] === undefined) {
          this.setVariable(key, value);
        }
      });
    }

    // Add current page to history before navigating
    if (this.currentPageId && !options.skipHistory) {
      this.history.push(this.currentPageId);
    }

    this.currentPageId = pageId;
    this.visitedPages.add(pageId);
    this.saveState();
    this.onPageChange(page, this);

    return true;
  }

  /**
   * Go back one page in history
   */
  goBack() {
    if (this.history.length === 0) {
      return false;
    }

    const previousPageId = this.history.pop();
    this.goTo(previousPageId, { skipHistory: true });
    return true;
  }

  /**
   * Go to the first page (restart)
   */
  restart() {
    const firstPageId = this.pages.keys().next().value;
    if (firstPageId) {
      this.history = [];
      this.goTo(firstPageId, { skipHistory: true });
    }
  }

  /**
   * Check if a page has been visited
   */
  hasVisited(pageId) {
    return this.visitedPages.has(pageId);
  }

  /**
   * Set a game variable
   */
  setVariable(key, value) {
    // Coerce string inputs (from ?set= / frontmatter) to typed values.
    if (typeof value === 'string') {
      if (value === 'true') value = true;
      else if (value === 'false') value = false;
      else if (/^-?\d+(\.\d+)?$/.test(value.trim())) value = Number(value);
    }

    this.variables[key] = value;
    this.onVariableChange(key, value, this.variables);
    this.saveState();
  }

  /**
   * Get a game variable
   */
  getVariable(key, defaultValue = null) {
    return this.variables[key] ?? defaultValue;
  }

  /**
   * Apply a list of variable effects (CUL-295). Each effect is
   * { var, op: 'set'|'add'|'subtract', value } where `value` is an expression
   * evaluated over the current variables. Undefined vars count as 0 for
   * add/subtract; a bad expression is skipped (others still apply).
   */
  applyEffects(effects) {
    if (!Array.isArray(effects)) return;
    const ctx = {
      getVariable: (k) => this.getVariable(k),
      hasVisited: (p) => this.hasVisited(p),
      random: () => this.random(),
    };
    effects.forEach((fx) => {
      if (!fx || !fx.var) return;
      let rhs;
      try {
        rhs = SimpleStoryExpression.toNumber(SimpleStoryExpression.run(String(fx.value), ctx));
      } catch (e) {
        console.warn('[SimpleStory] skipped bad effect value "' + fx.value + '":', e.message);
        if (typeof window !== 'undefined' && typeof window.hexReportError === 'function') {
          window.hexReportError(e, { event: 'player.effect_skipped', kind: fx.op || 'set', name: fx.var });
        }
        return;
      }
      const cur = SimpleStoryExpression.toNumber(this.getVariable(fx.var, 0)) || 0;
      let next;
      if (fx.op === 'add') next = cur + rhs;
      else if (fx.op === 'subtract') next = cur - rhs;
      else next = rhs; // 'set' (default)
      this.setVariable(fx.var, next);
    });
  }

  /**
   * Get current page data
   */
  getCurrentPage() {
    return this.pages.get(this.currentPageId);
  }

  /**
   * Check if we can go back
   */
  canGoBack() {
    return this.history.length > 0;
  }

  /**
   * Snapshot the live engine state into a plain serializable object.
   */
  _serializeState() {
    return {
      currentPageId: this.currentPageId,
      history: this.history,
      variables: this.variables,
      visitedPages: Array.from(this.visitedPages),
    };
  }

  /**
   * Restore live engine state from a serialized snapshot.
   */
  _applyState(state) {
    this.currentPageId = state.currentPageId;
    this.history = state.history || [];
    this.variables = state.variables || {};
    this.visitedPages = new Set(state.visitedPages || []);
  }

  /**
   * Save state to localStorage (autosave slot, namespaced per story)
   */
  saveState() {
    let reported = false;
    let ok = false;
    try {
      ok = SimpleStoryUtils.safeLocalStorage(this._autoKey, JSON.stringify(this._serializeState())) === true;
    } catch (e) {
      reported = true;
      console.warn('Could not save game state:', e);
      if (typeof window !== 'undefined' && typeof window.hexReportError === 'function') {
        window.hexReportError(e, { event: 'player.save_failed', reason: e && e.name });
      }
    }
    if (!ok) this._notifySaveUnavailable(reported);
  }

  /**
   * #56: a failed autosave write (disabled site storage, quota, file:// with
   * storage off) used to be invisible to the reader. Tell them once per
   * session, and report the browser's reason (an error-name short string,
   * never page or story data) when the failure wasn't already reported above.
   */
  _notifySaveUnavailable(alreadyReported) {
    if (this._saveUnavailableNotified) return;
    this._saveUnavailableNotified = true;
    if (!alreadyReported && typeof window !== 'undefined' && typeof window.hexReportError === 'function') {
      const reason = (typeof SimpleStoryUtils !== 'undefined' && SimpleStoryUtils.lastStorageError) || 'StorageError';
      window.hexReportError(new Error('autosave write failed'), { event: 'player.autosave_unavailable', reason });
    }
    if (typeof SimpleStoryUtils !== 'undefined' && typeof SimpleStoryUtils.showErrorNotification === 'function') {
      try {
        SimpleStoryUtils.showErrorNotification("Progress can't be saved in this browser mode. Host the story or allow site storage.");
      } catch (e) { /* the notice is best-effort; the report above still fires */ }
    }
  }

  /**
   * Load state from localStorage
   */
  loadState() {
    try {
      let saved = SimpleStoryUtils.safeLocalStorage(this._autoKey);
      // Legacy fallback: migrate the old global single-slot key if present.
      if (!saved) saved = SimpleStoryUtils.safeLocalStorage('simplestory_save');
      if (saved) { this._applyState(JSON.parse(saved)); return true; }
    } catch (e) {
      console.warn('Could not load game state:', e);
      if (typeof window !== 'undefined' && typeof window.hexReportError === 'function') {
        window.hexReportError(e, { event: 'player.load_failed', reason: e && e.name });
      }
    }
    return false;
  }

  /**
   * Clear saved state
   */
  clearState() {
    this.history = [];
    this.variables = {};
    this.visitedPages = new Set();
    this.currentPageId = null;
    SimpleStoryUtils.safeLocalStorage(this._autoKey, null);
  }

  /**
   * Read the per-story slot index (array of slot metadata).
   */
  _readIndex() {
    try {
      const raw = SimpleStoryUtils.safeLocalStorage(this._indexKey);
      return raw ? JSON.parse(raw) : [];
    } catch (e) { return []; }
  }

  /**
   * Write the per-story slot index.
   */
  _writeIndex(list) {
    SimpleStoryUtils.safeLocalStorage(this._indexKey, JSON.stringify(list));
  }

  /**
   * List named save slots (newest first). Never includes the autosave.
   */
  listSlots() {
    // Newest first.
    return this._readIndex().slice().sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt)));
  }

  /**
   * Save the current state to a named slot, updating the index.
   */
  saveToSlot(name) {
    name = String(name || '').trim();
    if (!name) return false;
    const page = this.getCurrentPage();
    const meta = {
      name,
      savedAt: new Date().toISOString(),
      pageId: this.currentPageId,
      pageTitle: (page && page.title) || this.currentPageId || '',
    };
    const ok = SimpleStoryUtils.safeLocalStorage(this._slotKey(name), JSON.stringify({ ...meta, state: this._serializeState() }));
    // If the slot blob didn't persist (quota/disabled storage), don't add a
    // phantom index entry that would list a save whose data is missing.
    if (ok !== true) return false;
    const index = this._readIndex().filter((s) => s.name !== name);
    index.push(meta);
    this._writeIndex(index);
    return true;
  }

  /**
   * Load state from a named slot and re-render.
   */
  loadFromSlot(name) {
    name = String(name || '').trim();
    this.lastSlotLoadError = null;
    const raw = SimpleStoryUtils.safeLocalStorage(this._slotKey(name));
    if (!raw) return false;
    try {
      const payload = JSON.parse(raw);
      const state = payload.state || payload;
      // #246: a save made before a page was renamed/removed must not be
      // applied — applying it would overwrite autosave with a dead page ID
      // and render nothing.
      if (!state || !this.pages.has(state.currentPageId)) {
        this.lastSlotLoadError = 'page_missing';
        return false;
      }
      this._applyState(state);
    } catch (e) { return false; }
    this.saveState(); // reflect the loaded state into autosave
    const page = this.getCurrentPage();
    if (page) this.onPageChange(page, this); // re-render
    return true;
  }

  /**
   * Delete a named slot and remove it from the index.
   */
  deleteSlot(name) {
    name = String(name || '').trim();
    SimpleStoryUtils.safeLocalStorage(this._slotKey(name), null);
    this._writeIndex(this._readIndex().filter((s) => s.name !== name));
    return true;
  }

  /**
   * Parse a navigation link with potential variable setting
   * Format: page-id?set=key:value&set=key2:value2
   */
  parseNavigationLink(href) {
    const qIdx = href.indexOf('?');
    const pageId = qIdx === -1 ? href : href.slice(0, qIdx);
    const assignments = [];
    if (qIdx !== -1) {
      const query = href.slice(qIdx + 1);
      // Manual parse (NOT URLSearchParams — it decodes '+' to space, breaking +=).
      query.split('&').forEach((part) => {
        const eq = part.indexOf('=');
        const name = (eq === -1 ? part : part.slice(0, eq)).trim();
        const rawValue = eq === -1 ? '' : part.slice(eq + 1);
        if (name !== 'set') return;
        const a = SimpleStoryEngine.parseAssignment(rawValue);
        if (a) assignments.push(a);
      });
    }
    return { pageId, assignments };
  }

  applyAssignments(assignments) {
    if (!assignments) return;
    const ctx = {
      getVariable: (k) => this.getVariable(k),
      hasVisited: (p) => this.hasVisited(p),
      random: () => this.random(),
    };
    assignments.forEach((a) => {
      if (a.kind === 'literal') {
        this.setVariable(a.name, a.source === '' ? true : a.source);
        return;
      }
      let exprSrc = a.source;
      if (a.op === '+=') exprSrc = `${a.name} + (${a.source})`;
      else if (a.op === '-=') exprSrc = `${a.name} - (${a.source})`;
      else if (a.op === '*=') exprSrc = `${a.name} * (${a.source})`;
      else if (a.op === '/=') exprSrc = `${a.name} / (${a.source})`;
      try {
        this.setVariable(a.name, SimpleStoryExpression.run(exprSrc, ctx));
      } catch (e) {
        console.warn('[SimpleStory] skipped bad assignment "' + a.source + '":', e.message);
        if (typeof window !== 'undefined' && typeof window.hexReportError === 'function') {
          window.hexReportError(e, { event: 'player.effect_skipped', kind: a.kind, name: a.name });
        }
      }
    });
  }
}

// Export for module usage
if (typeof module !== 'undefined' && module.exports) {
  module.exports = SimpleStoryEngine;
}
