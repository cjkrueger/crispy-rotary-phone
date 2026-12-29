/**
 * SimpleStory Utilities
 * Shared utility functions used across the codebase
 */
// ss-25/#184: the one message for media payloads that never loaded from
// browser storage (hydration failed, or still empty when a save runs).
const MEDIA_NOT_LOADED_MESSAGE = 'Images and audio could not load from browser storage. Reload, or leave private browsing.';

// ss-279: the one inline-link pattern, shared by renderer.js, StoryValidator.js
// and Retarget.js. [label](target) where the target allows one level of nested
// brackets — the same shape parser.js uses for whole-line links — so
// [Roll for it](attack?set=roll = dice(20)) keeps its final ')'. Each consumer
// builds its own RegExp from this source so `g` lastIndex is never shared.
const INLINE_LINK_SOURCE = '\\[([^\\]]+)\\]\\(([^()]*(?:\\([^()]*\\)[^()]*)*)\\)';

const SimpleStoryUtils = {
  /**
   * Source of the shared inline-link pattern (see INLINE_LINK_SOURCE above).
   * Build your own RegExp from it: new RegExp(SimpleStoryUtils.inlineLinkSource, 'g')
   */
  inlineLinkSource: INLINE_LINK_SOURCE,

  /**
   * Escape HTML special characters to prevent XSS.
   * Escapes & < > " ' so the result is safe in both text content AND
   * double-quoted attribute values. Previously only & < > were escaped,
   * which left attribute breakout possible (Bug 7: XSS via unescaped quotes).
   * @param {string} text - The text to escape
   * @returns {string} The escaped HTML-safe string
   */
  escapeHtml(text) {
    if (typeof text !== 'string') return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  },

  /**
   * Escape a string for safe interpolation inside a double-quoted HTML
   * attribute. Now equivalent to escapeHtml (which also escapes quotes), but
   * kept for call-site clarity and backwards compatibility.
   */
  escapeAttr(text) {
    return this.escapeHtml(text);
  },

  /**
   * Return `value` only when it is one of `allowed`; otherwise `fallback`.
   * Used to keep block fields that become CSS class names (notificationType,
   * adStyle, popupStyle, newsPreset, ...) from injecting arbitrary classes or
   * breaking out of the surrounding markup.
   * @param {*} value
   * @param {string[]} allowed
   * @param {string} [fallback='']
   * @returns {string}
   */
  sanitizeEnum(value, allowed, fallback = '') {
    return Array.isArray(allowed) && allowed.indexOf(value) !== -1 ? value : fallback;
  },

  /**
   * Accept only characters that can appear in a CSS colour/background value
   * (#hex, named colours, rgb()/hsl()/rgba()/hsla(), simple gradients). This
   * blocks `url(...)`, `expression(...)`, `}` and other CSS-injection payloads
   * when a field is written into a style attribute.
   * @param {*} value
   * @param {string} [fallback='']
   * @returns {string}
   */
  sanitizeColor(value, fallback = '') {
    if (typeof value !== 'string') return fallback;
    const trimmed = value.trim();
    if (!trimmed) return fallback;
    if (!/^#?[\w(),.% -]+$/.test(trimmed)) return fallback;
    // The allowed character set also matches `expression(...)` and `url(...)`;
    // reject those function forms outright.
    if (/\b(?:expression|url|image|image-set|element|javascript|behavior)\s*\(/i.test(trimmed)) return fallback;
    return trimmed;
  },

  /**
   * Return a URL safe to place in an `src`/`href`-like attribute, or '' when it
   * uses a script-capable scheme (javascript:, vbscript:, or a data: URL that
   * isn't an image/audio/video). Allows http(s), relative paths, blob:, asset://
   * and data:image|audio|video.
   * @param {*} url
   * @returns {string}
   */
  sanitizeUrl(url) {
    if (typeof url !== 'string') return '';
    const value = url.trim();
    if (!value) return '';
    // M1: browsers ignore control characters and spaces inside a scheme, so
    // "jav\tascript:" still executes. Test the character-stripped copy for a
    // script-capable scheme (or a non-media data: URL) before allowing it.
    const compact = value.replace(/[\u0000-\u0020]/g, '').toLowerCase();
    if (/^(?:javascript|vbscript):/.test(compact)) return '';
    if (/^data:/.test(compact)) {
      return /^data:(?:image|audio|video)\//.test(compact) ? value : '';
    }
    return value;
  },

  /**
   * Return a URL safe to place inside a single-quoted CSS `url(...)`. Runs the
   * value through sanitizeUrl and refuses anything that could end the quoted
   * string or start an escape: quotes, backslash or whitespace. Semicolons are
   * fine inside a quoted url (data: URLs contain them).
   * @param {*} url
   * @returns {string}
   */
  sanitizeCssUrl(url) {
    const value = this.sanitizeUrl(url);
    if (!value) return '';
    if (/['"\\\s]/.test(value)) return '';
    return value;
  },

  /**
   * Reduce a user-supplied asset filename to a safe basename: keep only
   * [A-Za-z0-9._-], strip leading dots (no `..` traversal) and fall back to
   * `image-<id>` when nothing usable remains.
   * @param {*} name
   * @param {*} id
   * @returns {string}
   */
  sanitizeFilename(name, id) {
    return String(name || '')
      .replace(/[^A-Za-z0-9._-]/g, '')
      .replace(/^\.+/, '') || `image-${id}`;
  },

  /**
   * Sandbox tokens the embed iframe is allowed to carry. `allow-same-origin` is
   * deliberately excluded: combined with `allow-scripts` it lets embedded code
   * escape the sandbox. Unknown tokens are dropped.
   * @param {*} value
   * @returns {string}
   */
  sanitizeSandbox(value) {
    const allowed = ['allow-scripts', 'allow-popups', 'allow-forms', 'allow-presentation'];
    const tokens = String(value || '')
      .split(/\s+/)
      .filter((t) => allowed.indexOf(t) !== -1);
    const unique = [...new Set(tokens)];
    return (unique.length ? unique : ['allow-scripts']).join(' ');
  },

  /**
   * Safely access localStorage with error handling
   * @param {string} key - The localStorage key
   * @param {string|null} [value] - The value to set (omit to get)
   * @returns {string|boolean|null} Retrieved value, success boolean, or null
   * @example
   * // Get value
   * const theme = SimpleStoryUtils.safeLocalStorage('theme');
   *
   * // Set value
   * const success = SimpleStoryUtils.safeLocalStorage('theme', 'dark');
   */
  safeLocalStorage(key, value) {
    try {
      if (value === undefined) {
        // Get operation
        return localStorage.getItem(key);
      } else if (value === null) {
        // Remove operation
        localStorage.removeItem(key);
        return true;
      } else {
        // Set operation
        localStorage.setItem(key, value);
        return true;
      }
    } catch (e) {
      // #56: short, redacted reason (error name only) for engine-level
      // autosave reporting — never the message, which can carry paths.
      this.lastStorageError = (e && e.name) || 'Error';
      if (typeof window !== 'undefined' && typeof window.hexReportError === 'function') {
        window.hexReportError(e, { event: 'player.storage_failed', reason: e && e.name });
      }
      if (e.name === 'QuotaExceededError') {
        console.error('localStorage quota exceeded. Please clear some data.');
        this.showErrorNotification('Storage limit reached. Please clear some browser data.');
      } else if (e.name === 'SecurityError') {
        console.error('localStorage access denied (private browsing mode?)');
        this.showErrorNotification('Storage is unavailable (private browsing or disabled). Your progress will not be saved.');
      } else {
        console.error('localStorage error:', e);
      }
      return value === undefined ? null : false;
    }
  },

  /**
   * Get the theme flash prevention script for inline use
   * This script prevents FOUC (Flash of Unstyled Content) during theme loading
   * @returns {string} The inline script content
   */
  getThemeFlashPreventionScript() {
    return `(function() {
  try {
    var stored = localStorage.getItem('simplestory_theme');
  } catch(e) {
    var stored = null;
  }
  var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  var theme = stored === 'system' || !stored ? (prefersDark ? 'dark' : 'light') : stored;
  document.documentElement.setAttribute('data-theme', theme);
})();`;
  },

  /**
   * Show a user-friendly error notification
   * @param {string} message - The error message to display
   * @param {number} [duration=5000] - How long to show the notification (ms)
   */
  showErrorNotification(message, duration = 5000) {
    // Create notification element
    const notification = document.createElement('div');
    notification.className = 'error-toast';
    notification.textContent = message;
    notification.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      background: #ef4444;
      color: white;
      padding: 12px 20px;
      border-radius: 8px;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
      z-index: 10000;
      font-size: 14px;
      max-width: 400px;
      animation: slideIn 0.3s ease;
    `;

    // Add animation styles if not already present
    if (!document.getElementById('error-toast-styles')) {
      const style = document.createElement('style');
      style.id = 'error-toast-styles';
      style.textContent = `
        @keyframes slideIn {
          from { transform: translateX(100%); opacity: 0; }
          to { transform: translateX(0); opacity: 1; }
        }
        @keyframes slideOut {
          from { transform: translateX(0); opacity: 1; }
          to { transform: translateX(100%); opacity: 0; }
        }
      `;
      document.head.appendChild(style);
    }

    // Add to document
    document.body.appendChild(notification);

    // Auto-remove after duration
    setTimeout(() => {
      notification.style.animation = 'slideOut 0.3s ease';
      setTimeout(() => notification.remove(), 300);
    }, duration);
  },

  /**
   * Debounce a function call
   * @param {Function} func - The function to debounce
   * @param {number} wait - The debounce delay in milliseconds
   * @returns {Function} The debounced function
   * @example
   * const debouncedSearch = SimpleStoryUtils.debounce(performSearch, 300);
   * input.addEventListener('input', debouncedSearch);
   */
  debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
      const later = () => {
        clearTimeout(timeout);
        func(...args);
      };
      clearTimeout(timeout);
      timeout = setTimeout(later, wait);
    };
  },

  /**
   * Generate a unique ID
   * @returns {string} A unique identifier
   */
  generateId() {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  },

  /**
   * Show a themed modal dialog. Resolves to true (confirm) or false (cancel).
   * Keyboard-accessible: Esc cancels, Enter confirms, Tab is trapped, and focus
   * is restored to the previously-focused element on close.
   * @param {string} message
   * @param {{title?:string, confirmText?:string, cancelText?:string, showCancel?:boolean, danger?:boolean}} [options]
   * @returns {Promise<boolean>}
   */
  showModal(message, options = {}) {
    const {
      title = '', confirmText = 'OK', cancelText = 'Cancel',
      showCancel = true, danger = false, buttons = null
    } = options;

    // `buttons` is an optional array of {text, value, role?, danger?}. When
    // present it replaces the fixed confirm/cancel pair (used for choices like
    // "Download first" / "Replace" / "Cancel"); showModal resolves to the
    // clicked button's `value`.
    const buttonDefs = Array.isArray(buttons) && buttons.length
      ? buttons
      : [
          ...(showCancel ? [{ text: cancelText, value: false, role: 'cancel' }] : []),
          { text: confirmText, value: true, role: 'confirm', danger }
        ];
    const cancelDef = buttonDefs.find(d => d.role === 'cancel');
    const primaryDef = buttonDefs.find(d => d.role !== 'cancel') || buttonDefs[0];
    const dismissResult = cancelDef ? cancelDef.value : null;

    return new Promise(resolve => {
      const overlay = document.createElement('div');
      overlay.className = 'ss-modal-overlay';

      const modal = document.createElement('div');
      modal.className = 'ss-modal';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');

      if (title) {
        const h = document.createElement('h2');
        h.className = 'ss-modal__title';
        h.textContent = title;
        modal.appendChild(h);
      }

      const p = document.createElement('p');
      p.className = 'ss-modal__message';
      p.textContent = message;
      modal.appendChild(p);

      const actions = document.createElement('div');
      actions.className = 'ss-modal__actions';

      const prevFocus = document.activeElement;
      let settled = false;
      const close = (result) => {
        if (settled) return;
        settled = true;
        document.removeEventListener('keydown', onKey, true);
        overlay.remove();
        if (prevFocus && typeof prevFocus.focus === 'function') prevFocus.focus();
        resolve(result);
      };

      let primaryBtn = null;
      buttonDefs.forEach((def) => {
        const btn = document.createElement('button');
        btn.className = 'ss-modal__btn '
          + (def.role === 'cancel' ? 'ss-modal__btn--cancel' : 'ss-modal__btn--confirm')
          + (def.danger ? ' ss-modal__btn--danger' : '');
        btn.textContent = def.text;
        btn.addEventListener('click', () => close(def.value));
        actions.appendChild(btn);
        if (def === primaryDef) primaryBtn = btn;
      });

      modal.appendChild(actions);
      overlay.appendChild(modal);

      // Dismissing (overlay click / Esc) cancels a confirm, or acknowledges an alert.
      overlay.addEventListener('click', (e) => { if (e.target === overlay) close(dismissResult); });
      const onKey = (e) => {
        if (e.key === 'Escape') { e.preventDefault(); close(dismissResult); }
        else if (e.key === 'Enter') { e.preventDefault(); if (primaryBtn) close(primaryDef.value); }
        else if (e.key === 'Tab') {
          const btns = Array.from(modal.querySelectorAll('button'));
          if (!btns.length) return;
          const first = btns[0], last = btns[btns.length - 1];
          if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
          else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        }
      };
      document.addEventListener('keydown', onKey, true);

      document.body.appendChild(overlay);
      if (primaryBtn) primaryBtn.focus();
    });
  },

  /**
   * Keydown handler shared by the studio's aria-modal panels: Escape closes
   * via `close`, Tab and Shift+Tab wrap within `panel` (focus trap) instead
   * of walking into the page behind the dialog.
   * @param {Element} panel - dialog element to keep focus inside
   * @param {Function} close - called on Escape
   * @returns {Function} keydown handler
   */
  panelKeyHandler(panel, close) {
    return (e) => {
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if (e.key === 'Tab') this.trapTab(panel, e);
    };
  },

  /**
   * Keep Tab / Shift+Tab inside a modal panel: at its last focusable element
   * Tab moves to the first, and at the first Shift+Tab moves to the last.
   * @param {Element} panel - dialog element
   * @param {KeyboardEvent} e - the Tab keydown
   */
  trapTab(panel, e) {
    if (!e || e.key !== 'Tab' || !panel || typeof panel.querySelectorAll !== 'function') return;
    const items = Array.from(panel.querySelectorAll(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    ));
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  },

  /**
   * In-app replacement for window.confirm. Returns a Promise<boolean>.
   */
  confirmDialog(message, options = {}) {
    return this.showModal(message, { confirmText: 'OK', cancelText: 'Cancel', showCancel: true, ...options });
  },

  /**
   * In-app replacement for window.alert. Returns a Promise that resolves when dismissed.
   */
  alertDialog(message, options = {}) {
    return this.showModal(message, { confirmText: 'OK', showCancel: false, ...options });
  },

  /**
   * Deep clone an object (supports JSON-serializable objects)
   * @param {any} obj - The object to clone
   * @returns {any} The cloned object
   */
  deepClone(obj) {
    if (typeof structuredClone === 'function') {
      return structuredClone(obj);
    }
    // Fallback for older browsers
    return JSON.parse(JSON.stringify(obj));
  },

  /**
   * Build one podcast episode row.
   * @param {object} episode - Episode data (number, title, description, duration)
   * @param {number} idx - Episode index
   * @param {string} playHtml - Markup for the trailing play control
   * @returns {string} Episode row HTML
   */
  podcastEpisodeRow(episode, idx, playHtml) {
    const epNum = episode.number || idx + 1;
    const epTitle = episode.title || `Episode ${epNum}`;
    const epDesc = episode.description || '';
    const epDuration = episode.duration || '';

    return `
        <div class="podcast-episode" data-episode-index="${idx}">
          <div class="podcast-episode-info">
            <div class="podcast-episode-number">EP ${this.escapeHtml(String(epNum))}</div>
            <div class="podcast-episode-title">${this.escapeHtml(epTitle)}</div>
            ${epDesc ? `<div class="podcast-episode-desc">${this.escapeHtml(epDesc)}</div>` : ''}
            ${epDuration ? `<div class="podcast-episode-duration">${this.escapeHtml(epDuration)}</div>` : ''}
          </div>
          ${playHtml}
        </div>
      `;
  },

  /**
   * Report an error to GlitchTip through the vendored reporter
   * (window.hexReportError), when it is present.
   * @param {Error} err - the failure
   * @param {string} source - report source tag
   * @param {Object} [meta] - extra report metadata
   */
  reportError(err, source, meta) {
    if (typeof window === 'undefined' || typeof window.hexReportError !== 'function') return;
    const error = err == null ? { name: 'Error', message: source } : err;
    window.hexReportError(error, meta ? { ...meta, source } : { source });
  },

  /**
   * The studio failed to write the project to localStorage (quota full or
   * storage unavailable). Report the first failure of a streak (autosave
   * retries every 30s) and return the user-facing reason for the notice.
   * @param {Error} err - the storage failure
   * @param {boolean} alreadyReported - true once this streak has been reported
   * @returns {string} the reason to show the user
   */
  projectSaveFailureReason(err, alreadyReported) {
    const quota = err && err.name === 'QuotaExceededError';
    if (!alreadyReported) this.reportError(err, 'studio.save_failed', { reason: quota ? 'quota' : 'unavailable' });
    return quota ? 'Storage is full.' : 'Storage is unavailable (private browsing or disabled).';
  },

  /**
   * ss-39: Best-effort request that the browser not silently evict our
   * IndexedDB / localStorage data. Resolves false if unsupported or the
   * browser declines (a normal state, not an error); reports
   * `studio.persist_request_failed` on throw only.
   * @returns {Promise<boolean>} true once storage is marked persistent
   */
  async requestPersistentStorage() {
    try {
      if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.persist) {
        return await navigator.storage.persist();
      }
    } catch (e) {
      this.reportError(e, 'studio.persist_request_failed');
    }
    return false;
  },

  /**
   * ss-25: the studio's post-load asset hydration failed (IndexedDB broken,
   * blocked, full, or a private window). The project just opened with every
   * image and audio payload empty — tell the user once what broke and what to
   * do, log the provider's reason, and report it. Never swallow it.
   * @param {Error} err - The hydration failure
   */
  notifyHydrateAssetsFailed(err) {
    const message = err && err.message ? err.message : String(err);
    if (SimpleStoryUtils.showErrorNotification) {
      SimpleStoryUtils.showErrorNotification(MEDIA_NOT_LOADED_MESSAGE, 8000);
    }
    console.error('Asset hydration failed:', message);
    SimpleStoryUtils.reportError(err, 'studio.hydrate_assets_failed');
  },

  /**
   * #184: a .sss backup or online save was refused because asset payloads
   * never loaded from browser storage — the file or body would carry every
   * image empty (and the server rejects such a save). Shows the existing
   * hydration message and reports the block with the hydration error's
   * reason. `err` is null when hydration never reported a failure.
   * @param {Error|null} err - The hydration failure, when there was one
   */
  notifyBackupBlockedMissingAssets(err, block) {
    if (this.showErrorNotification) {
      this.showErrorNotification(MEDIA_NOT_LOADED_MESSAGE, 8000);
    }
    // #212: the report carries why the save is blocked ('absent' or the
    // hydration error's message) and how many payloads are blocking.
    const meta = block ? { reason: block.reason, count: block.count } : undefined;
    this.reportError(err, 'studio.backup_blocked_missing_assets', meta);
  },

  /**
   * Download a blob as a file (an invisible link + click). Shared by the
   * studio's .sss export; Exporter keeps its own copy until it next shrinks.
   * @param {Blob} blob
   * @param {string} filename
   */
  downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  },

  /**
   * Backup-reminder facts that survive reloads (#33): when the last .sss was
   * downloaded (ms, in localStorage) and why the studio should ask for one
   * now. The reminder UI itself is Studio's; this holds the facts and the
   * decision, so it stays unit-testable without a DOM. Browsers (notably
   * Safari) can evict non-persistent script-writable storage after a week
   * without interaction, so a low-edit-rate story needs an age-based nudge.
   */
  backupReminder: {
    KEY: 'simplestory_last_backup_at',
    STALE_DAYS: 3,
    _lastBackupAt: null,
    _granted: undefined,
    _attached: false,
    _onRecord: null,

    /** Read the stored backup time (call once when the studio starts). */
    attach() {
      this._attached = true;
      this._lastBackupAt = null;
      this._granted = undefined;
      try {
        const raw = localStorage.getItem(this.KEY);
        const ms = Number(raw);
        if (raw !== null && Number.isFinite(ms)) this._lastBackupAt = ms;
      } catch (e) { /* ignore */ }
    },

    /** A .sss was just downloaded (called where the edit counter resets). */
    record() {
      this._lastBackupAt = Date.now();
      try { localStorage.setItem(this.KEY, String(this._lastBackupAt)); } catch (e) { /* ignore */ }
      if (typeof this._onRecord === 'function') this._onRecord(this._lastBackupAt);
    },

    /** One callback for the status bar; null clears it. */
    onRecord(fn) {
      this._onRecord = typeof fn === 'function' ? fn : null;
    },

    /** Keep navigator.storage.persist()'s answer (undefined = not asked). */
    setPersistence(granted) {
      this._granted = granted;
    },

    lastBackupAt() {
      return this._lastBackupAt;
    },

    /**
     * Why the backup reminder should show right now, or null. The story must
     * have content, and the trigger is one of: no backup ever downloaded, the
     * last one over STALE_DAYS old, or persistent storage refused. While the
     * user is signed in without a sync conflict the story is saved online, so
     * there is no reason (#76).
     * @param {object} pm - the ProjectManager (for isProjectEmpty)
     * @param {object} [sync] - the studio's OnlineSync (user/conflict)
     * @returns {string|null} 'never' | 'stale' | 'unpersisted' | null
     */
    reason(pm, sync) {
      if (!this._attached || !pm || pm.isProjectEmpty()) return null;
      if (sync && sync.user && !sync.conflict) return null;
      if (this._granted === false) return 'unpersisted';
      if (this._lastBackupAt === null) return 'never';
      if (Date.now() - this._lastBackupAt > this.STALE_DAYS * 24 * 60 * 60 * 1000) return 'stale';
      return null;
    },

    /**
     * True on iOS Safari, whose Home Screen web apps are exempt from the
     * 7-day script-writable storage eviction.
     * @returns {boolean}
     */
    isIOSSafari() {
      if (typeof navigator === 'undefined') return false;
      const ua = navigator.userAgent || '';
      const iOS = /iP(hone|ad|od)/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      return iOS && !/CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/.test(ua);
    },

    /** Bar text: states the fact (no-chatty-UI), e.g. "Last backup: never". */
    message(reason) {
      if (reason === 'never') return 'Last backup: never. Your story is only saved in this browser.';
      if (reason === 'stale') {
        const days = Math.max(1, Math.floor((Date.now() - this._lastBackupAt) / (24 * 60 * 60 * 1000)));
        return `Last backup: ${days} days ago. Your story is only saved in this browser.`;
      }
      if (reason === 'unpersisted') {
        const text = 'Persistent storage was not granted. Your story is only saved in this browser.';
        return this.isIOSSafari() ? `${text} Add to Home Screen to keep stories.` : text;
      }
      return 'Your story is only saved in this browser. Download a backup to keep it safe.';
    }
  }
};

// Make available globally
if (typeof window !== 'undefined') {
  window.SimpleStoryUtils = SimpleStoryUtils;
}

// Export for module usage (tests / Node)
if (typeof module !== 'undefined' && module.exports) {
  module.exports = SimpleStoryUtils;
}
