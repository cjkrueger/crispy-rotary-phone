/**
 * SimpleStory App
 * Main application controller with navigation bar
 */

class SimpleStoryApp {
  constructor(options = {}) {
    this.container = options.container || document.body;
    this.pagesSource = options.pages || [];

    // CUL-292: optional device-frame "chrome" around the player.
    this.frame = options.frame || 'none';
    this.frameTitle = options.title || (typeof document !== 'undefined' && document.title) || '';

    // Optional custom game theme (story-wide default; pages may override).
    // Resolved + applied to the player root on every page change.
    this.storyTheme = options.theme || null;

    // CUL-295: author-declared tracked variables for the inventory/stats HUD.
    this.tracked = options.tracked || [];

    // CUL-296/#52: per-story save namespace. Exports pass the project's
    // stable random meta.id as storyId, so two same-titled stories (and a
    // renamed story) keep separate/stable namespaces. Only without an id
    // (old exports) do we fall back to a slug of the title.
    this.storyId = options.storyId || SimpleStoryApp.slugify(options.title) || 'default';

    // #54: ending page ids (no outgoing links) + the author's show/hide
    // toggle, from the export. Reached endings persist in their own
    // localStorage key so Restart keeps them.
    this.endings = Array.isArray(options.endings) ? options.endings : [];
    this.endingSet = new Set(this.endings);
    this.showEndings = options.showEndings !== false;

    // #52: first run under a stable id — carry over any reader saves stored
    // under the legacy title-slug keys so existing readers keep progress.
    if (options.storyId) {
      const legacySlug = SimpleStoryApp.slugify(options.title);
      if (legacySlug && legacySlug !== options.storyId && typeof SimpleStoryEngine.migrateSaves === 'function') {
        SimpleStoryEngine.migrateSaves(options.storyId, legacySlug);
      }
    }

    // Create engine. CUL-297: forward an optional `seed` so a story/export can
    // opt into deterministic random playback (and so manual testing is
    // reproducible). Undefined seed -> engine falls back to Math.random.
    this.engine = new SimpleStoryEngine({
      seed: options.seed,
      storyId: this.storyId,
      onPageChange: (page) => this.onPageChange(page),
      onVariableChange: (key, value, all) => this.onVariableChange(key, value, all)
    });

    // Create renderer
    this.renderer = new SimpleStoryRenderer(this.engine);
    // CUL-291: enable per-block typewriter reveal in the runtime player (and
    // exports). The Studio live-preview uses its own renderer which stays
    // default-off so it doesn't re-type on every keystroke.
    this.renderer.typewriterEnabled = true;

    // Theme Manager (respects saved preference and system preference)
    this.themeManager = new ThemeManager({
      storageKey: 'simplestory_theme'
    });

    // DOM elements
    this.navBar = null;
    this.pageContainer = null;
    this.backButton = null;
    this.restartButton = null;
    this.themeToggle = null;
    this.muteToggle = null;
    this.savesButton = null;

    // Ambient audio (player-level: persists across pages)
    this.audioEl = null;
    this.audioMuted = false;
    this._audioGestureArmed = false;
    this._audioGestureHandler = null;
    this._audioPlayPending = false;
    this._audioRefusalReported = false;

    // Transition settings
    this.transitionDuration = options.transitionDuration || 300;

    this.init();
  }

  /**
   * Slugify a string for use as a per-story save namespace id.
   * Lowercase, non-alphanumerics -> '-', trim leading/trailing dashes.
   * @param {string} s
   * @returns {string}
   */
  static slugify(s) {
    return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  }

  /**
   * #54: per-story key holding the ids of endings the reader has reached.
   * Separate from the autosave so Restart keeps found endings.
   * @param {string} storyId
   * @returns {string}
   */
  static endingsKey(storyId) {
    return 'ss::' + (storyId || 'default') + '::endings';
  }

  /**
   * #54: the stored ending ids for a story (deduped on write); [] if none.
   * @param {string} storyId
   * @returns {string[]}
   */
  static readEndings(storyId) {
    let found = [];
    try {
      const parsed = JSON.parse(SimpleStoryUtils.safeLocalStorage(SimpleStoryApp.endingsKey(storyId)));
      if (Array.isArray(parsed)) found = parsed.filter((id) => typeof id === 'string');
    } catch (e) { /* absent or corrupt — nothing found yet */ }
    return found;
  }

  /**
   * #54: record a reached ending id (deduped) for a story.
   * @param {string} storyId
   * @param {string} pageId
   */
  static recordEnding(storyId, pageId) {
    const found = SimpleStoryApp.readEndings(storyId);
    if (found.includes(pageId)) return;
    found.push(pageId);
    // #57: a refused write (full or blocked storage) must not drop the count
    // silently — report it; reader-visible behavior is unchanged.
    const saved = SimpleStoryUtils.safeLocalStorage(SimpleStoryApp.endingsKey(storyId), JSON.stringify(found));
    if (saved !== false) return;
    const reason = SimpleStoryUtils.lastStorageError || 'Error';
    if (typeof window !== 'undefined' && typeof window.hexReportError === 'function') {
      window.hexReportError(new Error('endings write failed'), { event: 'endings.save_failed', reason });
    }
  }

  /**
   * Initialize the application
   */
  init() {
    this.createLayout();
    this.loadPages();
    this.start();
  }

  /**
   * Create the main layout with nav bar
   */
  createLayout() {
    // Clear container
    this.container.innerHTML = '';
    this.container.className = 'simplestory-app';

    // Create nav bar
    this.navBar = document.createElement('nav');
    this.navBar.className = 'simplestory-nav';
    this.navBar.innerHTML = `
      <button class="nav-btn back-btn" title="Go Back" disabled>
        <svg viewBox="0 0 24 24" width="20" height="20">
          <path fill="currentColor" d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/>
        </svg>
        <span class="nav-btn-text">Back</span>
      </button>
      <div class="nav-title"></div>
      <div class="nav-actions">
        <button class="nav-btn saves-btn" title="Saves" aria-label="Open saves menu">
          <svg viewBox="0 0 24 24" width="18" height="18">
            <path fill="currentColor" d="M17 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V7l-4-4zm-5 16a3 3 0 1 1 0-6 3 3 0 0 1 0 6zm3-10H5V5h10v4z"/>
          </svg>
        </button>
        <button class="nav-btn mute-toggle-btn" title="Mute Audio" aria-label="Mute audio">
          <svg class="audio-icon-on" viewBox="0 0 24 24" width="18" height="18">
            <path fill="currentColor" d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/>
          </svg>
          <svg class="audio-icon-off" viewBox="0 0 24 24" width="18" height="18" style="display:none">
            <path fill="currentColor" d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"/>
          </svg>
        </button>
        <button class="nav-btn theme-toggle-btn" title="Toggle Theme" aria-label="Toggle Theme">
          <svg class="theme-icon-dark" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path fill="currentColor" d="M12 3c-4.97 0-9 4.03-9 9s4.03 9 9 9 9-4.03 9-9c0-.46-.04-.92-.1-1.36-.98 1.37-2.58 2.26-4.4 2.26-2.98 0-5.4-2.42-5.4-5.4 0-1.81.89-3.42 2.26-4.4-.44-.06-.9-.1-1.36-.1z"/>
          </svg>
          <svg class="theme-icon-light" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path fill="currentColor" d="M12 7c-2.76 0-5 2.24-5 5s2.24 5 5 5 5-2.24 5-5-2.24-5-5-5zM2 13h2c.55 0 1-.45 1-1s-.45-1-1-1H2c-.55 0-1 .45-1 1s.45 1 1 1zm18 0h2c.55 0 1-.45 1-1s-.45-1-1-1h-2c-.55 0-1 .45-1 1s.45 1 1 1zM11 2v2c0 .55.45 1 1 1s1-.45 1-1V2c0-.55-.45-1-1-1s-1 .45-1 1zm0 18v2c0 .55.45 1 1 1s1-.45 1-1v-2c0-.55-.45-1-1-1s-1 .45-1 1zM5.99 4.58a.996.996 0 0 0-1.41 0 .996.996 0 0 0 0 1.41l1.06 1.06c.39.39 1.03.39 1.41 0s.39-1.03 0-1.41L5.99 4.58zm12.37 12.37a.996.996 0 0 0-1.41 0 .996.996 0 0 0 0 1.41l1.06 1.06c.39.39 1.03.39 1.41 0a.996.996 0 0 0 0-1.41l-1.06-1.06zm1.06-10.96a.996.996 0 0 0 0-1.41.996.996 0 0 0-1.41 0l-1.06 1.06c-.39.39-.39 1.03 0 1.41s1.03.39 1.41 0l1.06-1.06zM7.05 18.36a.996.996 0 0 0 0-1.41.996.996 0 0 0-1.41 0l-1.06 1.06c-.39.39-.39 1.03 0 1.41s1.03.39 1.41 0l1.06-1.06z"/>
          </svg>
        </button>
        <button class="nav-btn restart-btn" title="Restart" aria-label="Restart">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path fill="currentColor" d="M12 5V1L7 6l5 5V7c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6H4c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z"/>
          </svg>
        </button>
      </div>
    `;

    // CUL-292: when a device frame is requested, parent the nav + page content
    // inside a decorative frame wrapper (chrome is drawn purely with CSS
    // pseudo-elements). When frame === 'none', append directly to the container
    // exactly as before so the full-bleed behavior is unchanged.
    let mountTarget = this.container;
    if (this.frame !== 'none') {
      const frameEl = document.createElement('div');
      frameEl.className = 'ss-frame ss-frame--' + this.frame;
      if (this.frameTitle) frameEl.setAttribute('data-frame-title', this.frameTitle);
      const screen = document.createElement('div');
      screen.className = 'ss-frame__screen';
      frameEl.appendChild(screen);
      this.container.appendChild(frameEl);
      mountTarget = screen;
    }
    this._mountTarget = mountTarget;

    mountTarget.appendChild(this.navBar);

    // Get nav button references
    this.backButton = this.navBar.querySelector('.back-btn');
    this.restartButton = this.navBar.querySelector('.restart-btn');
    this.themeToggle = this.navBar.querySelector('.theme-toggle-btn');
    this.muteToggle = this.navBar.querySelector('.mute-toggle-btn');
    this.savesButton = this.navBar.querySelector('.saves-btn');
    this.navTitle = this.navBar.querySelector('.nav-title');

    // Attach nav handlers
    this.backButton.addEventListener('click', () => this.goBack());
    this.restartButton.addEventListener('click', () => this.restart());
    this.themeToggle.addEventListener('click', () => this.toggleTheme());
    this.muteToggle.addEventListener('click', () => this.toggleMute());
    this.savesButton.addEventListener('click', () => this.openSavesPanel());

    // Update theme toggle icon based on current theme
    this.updateThemeToggleIcon();

    // CUL-295: inventory/stats HUD in the nav (only if the story declares
    // tracked vars). Uses the shared helper, bound to the live engine.
    if (typeof SimpleStoryHud !== 'undefined' && this.tracked.length) {
      this._hud = SimpleStoryHud.mount(this.navBar, { tracked: this.tracked, engine: this.engine });
    }

    // Create page container
    this.pageContainer = document.createElement('main');
    this.pageContainer.className = 'simplestory-content';
    this._mountTarget.appendChild(this.pageContainer);

    // Persistent player-level ambient audio element. Kept inside the same mount
    // target (the frame screen when framed) so it survives across pages.
    this.audioEl = document.createElement('audio');
    this.audioEl.className = 'ambient-audio';
    this._mountTarget.appendChild(this.audioEl);
  }

  /**
   * Update ambient audio for a page. Ambient tracks persist across pages: a
   * page with no ambient block keeps the current track playing; a page with the
   * same track does not restart it; a new track swaps and plays.
   */
  updateAmbient(page) {
    const ambient = page.blocks.find(b => b.type === 'ambient');
    if (!ambient || !ambient.sound) return; // no ambient on this page -> keep current track playing
    const src = (this.renderer && this.renderer.resolveAssetUrl) ? this.renderer.resolveAssetUrl(ambient.sound) : ambient.sound;
    const resolvedAbs = new URL(src, document.baseURI).href;
    if (this.audioEl.src === resolvedAbs) return; // same track already playing -> don't restart
    this.audioEl.src = src;
    this.audioEl.loop = !!ambient.loop;
    this.playAmbient();
  }

  /**
   * Attempt to play the ambient track. Browsers block autoplay without a user
   * gesture; if play() rejects, arm a one-time gesture listener to start it.
   */
  playAmbient() {
    const result = this.audioEl.play();
    if (result && typeof result.then === 'function') {
      result.catch((err) => {
        // Expected on iPhone before any tap (autoplay policy); the gesture
        // listener below starts the track. Not an error worth reporting.
        console.info('audio.autoplay_refused', err && err.name);
        this.armAudioGesture();
      });
    }
  }

  /**
   * Arm document gesture listeners that start ambient audio.
   *
   * Only some input events grant user activation: a pointerdown from a finger
   * does not (a touch activates on touchend/click), so a phone could refuse
   * the retry and never play the track. We therefore listen for the events
   * that do activate - click, touchend, pointerup (mouse) and keydown.
   *
   * The listeners stay armed until play() actually resolves: a refused play
   * leaves the track silent, so the next tap has to be able to try again.
   */
  armAudioGesture() {
    if (this._audioGestureArmed) return;
    this._audioGestureArmed = true;
    this._audioRefusalReported = false;
    const types = ['click', 'touchend', 'pointerup', 'keydown'];
    const handler = (event) => {
      if (!this.grantsUserActivation(event)) return Promise.resolve();
      if (this._audioPlayPending) return Promise.resolve(); // one attempt in flight
      this._audioPlayPending = true;
      let result;
      try {
        result = this.audioEl.play();
      } catch (err) {
        this._audioPlayPending = false;
        this.reportAudioRefusal(err);
        return Promise.resolve();
      }
      if (!result || typeof result.then !== 'function') {
        this._audioPlayPending = false;
        this.disarmAudioGesture();
        return Promise.resolve();
      }
      return result.then(
        () => {
          this._audioPlayPending = false;
          this.disarmAudioGesture();
        },
        (err) => {
          this._audioPlayPending = false;
          this.reportAudioRefusal(err);
        }
      );
    };
    this._audioGestureHandler = handler;
    for (const type of types) document.addEventListener(type, handler);
  }

  /**
   * Whether an input event grants user activation (and so lets play() start).
   * A pointerup only activates for a mouse; a finger's pointerup arrives
   * before touchend, and using it would spend the gesture on a refused play.
   */
  grantsUserActivation(event) {
    if (!event || !event.type) return true;
    if (event.type === 'pointerup') return event.pointerType !== 'touch' && event.pointerType !== 'pen';
    return true;
  }

  /**
   * Remove the armed gesture listeners (the track is playing).
   */
  disarmAudioGesture() {
    const handler = this._audioGestureHandler;
    if (handler) {
      for (const type of ['click', 'touchend', 'pointerup', 'keydown']) document.removeEventListener(type, handler);
    }
    this._audioGestureHandler = null;
    this._audioGestureArmed = false;
  }

  /**
   * Report a refused play() once per arm: the listeners stay armed after a
   * refusal, so every further tap would otherwise report the same refusal.
   */
  reportAudioRefusal(err) {
    if (this._audioRefusalReported) return;
    this._audioRefusalReported = true;
    if (typeof window !== 'undefined' && typeof window.hexReportError === 'function') {
      window.hexReportError(err, { event: 'audio.play_refused', reason: err && err.name, afterTap: true });
    }
  }

  /**
   * Toggle ambient audio mute state and update the button.
   */
  toggleMute() {
    this.audioMuted = !this.audioMuted;
    this.audioEl.muted = this.audioMuted;
    this.updateMuteToggleIcon();
  }

  /**
   * Update the mute toggle button icon + aria-label based on mute state.
   */
  updateMuteToggleIcon() {
    if (!this.muteToggle) return;
    const onIcon = this.muteToggle.querySelector('.audio-icon-on');
    const offIcon = this.muteToggle.querySelector('.audio-icon-off');
    if (onIcon) onIcon.style.display = this.audioMuted ? 'none' : 'block';
    if (offIcon) offIcon.style.display = this.audioMuted ? 'block' : 'none';
    const label = this.audioMuted ? 'Unmute audio' : 'Mute audio';
    this.muteToggle.setAttribute('aria-label', label);
    this.muteToggle.setAttribute('title', this.audioMuted ? 'Unmute Audio' : 'Mute Audio');
  }

  /**
   * CUL-296: Open the Saves panel. A self-contained modal overlay that reuses
   * the `.ss-modal` overlay styles + a11y pattern (Esc to close, focus restore,
   * overlay-click to dismiss). Lets the player create/overwrite/load/delete
   * named save slots scoped to this story. CSP-safe: all handlers are attached
   * via addEventListener and all user-derived strings use textContent.
   */
  openSavesPanel() {
    const overlay = document.createElement('div');
    overlay.className = 'ss-modal-overlay';

    const modal = document.createElement('div');
    modal.className = 'ss-modal ss-modal--saves';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'Saves');

    const heading = document.createElement('h2');
    heading.className = 'ss-modal__title';
    heading.textContent = 'Saves';
    modal.appendChild(heading);

    // #54: endings progress in the reader menu — only when the story has two
    // or more endings and the author hasn't turned the label off.
    if (this.showEndings && this.endings.length >= 2) {
      const reached = new Set(SimpleStoryApp.readEndings(this.storyId).filter((id) => this.endingSet.has(id)));
      const endingsRow = document.createElement('p');
      endingsRow.className = 'ss-saves__meta';
      endingsRow.textContent = 'Endings ' + reached.size + ' of ' + this.endings.length;
      modal.appendChild(endingsRow);
    }

    // --- New-save row -------------------------------------------------------
    const newRow = document.createElement('div');
    newRow.className = 'ss-saves__new';

    const label = document.createElement('label');
    label.className = 'ss-saves__new-label';
    const labelText = document.createElement('span');
    labelText.className = 'sr-only';
    labelText.textContent = 'New save name';
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'ss-saves__input';
    input.placeholder = 'Save name';
    input.setAttribute('aria-label', 'New save name');
    label.appendChild(labelText);
    label.appendChild(input);

    const saveBtn = document.createElement('button');
    saveBtn.className = 'ss-modal__btn ss-modal__btn--confirm ss-saves__save-btn';
    saveBtn.type = 'button';
    saveBtn.textContent = 'Save';

    newRow.appendChild(label);
    newRow.appendChild(saveBtn);
    modal.appendChild(newRow);

    // --- Saves list ---------------------------------------------------------
    const list = document.createElement('ul');
    list.className = 'ss-saves';
    modal.appendChild(list);

    const emptyMsg = document.createElement('p');
    emptyMsg.className = 'ss-saves__empty';
    emptyMsg.textContent = 'No saved games yet.';
    modal.appendChild(emptyMsg);

    // --- Close action -------------------------------------------------------
    const actions = document.createElement('div');
    actions.className = 'ss-modal__actions';
    const closeBtn = document.createElement('button');
    closeBtn.className = 'ss-modal__btn ss-modal__btn--cancel';
    closeBtn.type = 'button';
    closeBtn.textContent = 'Close';
    actions.appendChild(closeBtn);
    modal.appendChild(actions);

    overlay.appendChild(modal);

    const prevFocus = this.savesButton;
    let settled = false;
    const close = () => {
      if (settled) return;
      settled = true;
      document.removeEventListener('keydown', onKey, true);
      overlay.remove();
      if (prevFocus && typeof prevFocus.focus === 'function') prevFocus.focus();
    };

    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); close(); }
    };
    document.addEventListener('keydown', onKey, true);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
    closeBtn.addEventListener('click', () => close());

    // Render (or re-render) the list of named slots.
    const renderList = () => {
      list.innerHTML = '';
      const slots = this.engine.listSlots();
      emptyMsg.style.display = slots.length ? 'none' : '';
      list.style.display = slots.length ? '' : 'none';

      slots.forEach((slot) => {
        const row = document.createElement('li');
        row.className = 'ss-saves__row';

        const info = document.createElement('div');
        info.className = 'ss-saves__info';

        const name = document.createElement('div');
        name.className = 'ss-saves__name';
        name.textContent = slot.name;
        info.appendChild(name);

        const meta = document.createElement('div');
        meta.className = 'ss-saves__meta';
        let when = '';
        try { when = new Date(slot.savedAt).toLocaleString(); } catch (e) { when = String(slot.savedAt || ''); }
        meta.textContent = (slot.pageTitle || '') + (when ? ' — ' + when : '');
        info.appendChild(meta);

        row.appendChild(info);

        const rowActions = document.createElement('div');
        rowActions.className = 'ss-saves__actions';

        const loadBtn = document.createElement('button');
        loadBtn.className = 'ss-modal__btn ss-modal__btn--confirm';
        loadBtn.type = 'button';
        loadBtn.textContent = 'Load';
        loadBtn.addEventListener('click', () => {
          const loaded = this.engine.loadFromSlot(slot.name);
          if (!loaded) {
            this._reportSlotFailure('player.slot_load_failed', 'slot load failed', this.engine.lastSlotLoadError || 'missing_or_corrupt');
            SimpleStoryUtils.alertDialog('Could not load that save.');
            return;
          }
          // #280: loadFromSlot swaps variables without onVariableChange.
          if (this._hud) this._hud.refresh();
          close();
        });

        const delBtn = document.createElement('button');
        delBtn.className = 'ss-modal__btn ss-modal__btn--danger';
        delBtn.type = 'button';
        delBtn.textContent = 'Delete';
        delBtn.addEventListener('click', async () => {
          const ok = await SimpleStoryUtils.confirmDialog('Delete save "' + slot.name + '"?', { danger: true });
          if (!ok) return;
          this.engine.deleteSlot(slot.name);
          renderList();
        });

        rowActions.appendChild(loadBtn);
        rowActions.appendChild(delBtn);
        row.appendChild(rowActions);
        list.appendChild(row);
      });
    };

    const doSave = async () => {
      const value = input.value.trim();
      if (!value) { input.focus(); return; }
      const exists = this.engine.listSlots().some((s) => s.name === value);
      if (exists) {
        const ok = await SimpleStoryUtils.confirmDialog('Overwrite "' + value + '"?');
        if (!ok) return;
      }
      const saved = this.engine.saveToSlot(value);
      if (!saved) {
        this._reportSlotFailure('player.slot_save_failed', 'slot save failed', 'not_persisted');
        await SimpleStoryUtils.alertDialog('Could not save. Storage may be full or off.');
        return;
      }
      input.value = '';
      renderList();
    };

    saveBtn.addEventListener('click', () => { doSave(); });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); doSave(); }
    });

    renderList();
    document.body.appendChild(overlay);
    input.focus();
  }

  /**
   * Report a failed save-slot write or load through the vendored error
   * reporter, when it is present.
   * @param {string} event - report event tag
   * @param {string} message - plain failure description
   * @param {string} reason - failure reason
   */
  _reportSlotFailure(event, message, reason) {
    if (typeof window === 'undefined' || typeof window.hexReportError !== 'function') return;
    window.hexReportError(new Error(message), { event, reason });
  }

  /**
   * Load and parse all pages
   */
  loadPages() {
    const pages = this.pagesSource.map(source => {
      if (typeof source === 'string') {
        return SimpleStoryParser.parse(source);
      }
      return source;
    });

    this.engine.registerPages(pages);
  }

  /**
   * Start the game
   */
  start() {
    // Check for saved state
    if (this.engine.currentPageId && this.engine.pages.has(this.engine.currentPageId)) {
      // Resume from saved position
      const page = this.engine.getCurrentPage();
      // #135: resuming onto an ending page — endings have no outgoing choices,
      // so give the reader a Restart action where choices would be.
      this.onPageChange(page, { resumedEnding: this.endingSet.has(page.id) });
    } else {
      // Start from first page
      const firstPageId = this.engine.pages.keys().next().value;
      if (firstPageId) {
        this.engine.goTo(firstPageId);
      } else {
        // No pages at all — guide the author instead of showing a blank canvas
        this.showMessagePanel(
          'This story has no pages yet',
          'Add a page to get started.'
        );
      }
    }
    // #68: only page changes from here on move focus; first load must not.
    this._started = true;
  }

  /**
   * Render a centered message panel into the page container.
   * Used for empty-state and render-error feedback.
   * @param {string} title - Heading text
   * @param {string} detail - Supporting text
   * @param {boolean} [isError=false] - Style as an error
   */
  showMessagePanel(title, detail, isError = false) {
    const panel = document.createElement('div');
    panel.className = isError ? 'story-message story-error' : 'story-message';
    const h = document.createElement('h2');
    h.textContent = title;
    const p = document.createElement('p');
    p.textContent = detail;
    panel.appendChild(h);
    panel.appendChild(p);
    this.pageContainer.innerHTML = '';
    this.pageContainer.appendChild(panel);
  }

  /**
   * Handle page change
   */
  onPageChange(page, opts = {}) {
    // #54: record a reached ending (deduped, survives Restart).
    if (page && this.endingSet.has(page.id)) {
      SimpleStoryApp.recordEnding(this.storyId, page.id);
    }

    // Apply the resolved custom theme (story default + page override) to the
    // player root before render so colors are in place as the page appears.
    if (typeof SimpleStoryTheme !== 'undefined') {
      const effective = SimpleStoryTheme.resolveTheme(this.storyTheme, page.theme);
      SimpleStoryTheme.applyTo(this.container, effective);
      // A custom theme owns the look — hide the in-game light/dark toggle.
      if (this.themeToggle) this.themeToggle.style.display = effective.custom ? 'none' : '';
    }

    // Update nav state
    this.updateNav(page);

    // Update ambient audio (persists across pages)
    this.updateAmbient(page);

    // Get transition settings from page
    const transition = page.blocks.find(b => b.type === 'transition');
    const duration = transition?.duration || this.transitionDuration;
    const transitionType = transition?.transitionType || 'fade';

    // Render new page — fail soft so one bad page/block doesn't blank the app
    let newContent;
    try {
      newContent = this.renderer.render(page);
    } catch (err) {
      console.error(`Failed to render page "${page.id || page.title || ''}":`, err);
      this.showMessagePanel(
        'This page could not be displayed',
        `There's a problem with the content of "${page.title || page.id || 'this page'}". Check its blocks for errors.`,
        true
      );
      return;
    }

    // #135: resumed directly onto an ending page — render one Restart action.
    if (opts.resumedEnding) {
      newContent.appendChild(this.buildRestartAction());
    }

    // Apply transition
    this.transitionTo(newContent, transitionType, duration);

    // #68: after a page change (not on first load) move focus to the new
    // page's container so keyboard users land in it. Transitions swap the
    // content asynchronously (fade/glitch append after `duration`), so wait
    // for it to actually be inside the container. Focus alone does not scroll
    // when the new page is taller than the viewport, so also reset the scroll
    // position: the document scrolls when unframed (nav is sticky), and the
    // frame screen (.ss-frame__screen, overflow: auto) scrolls when framed.
    if (this._started) {
      newContent.setAttribute('tabindex', '-1');
      // Just past the transition's own swap timer, so the new page is in
      // the container by the time this runs.
      setTimeout(() => {
        if (!this.pageContainer.contains(newContent)) return;
        window.scrollTo(0, 0);
        this._mountTarget.scrollTop = 0;
        newContent.focus({ preventScroll: true });
      }, duration + 20);
    }

    // Update document title
    if (page.title) {
      document.title = page.title;
    }
  }

  /**
   * Update navigation bar state
   */
  updateNav(page) {
    // Update back button state
    this.backButton.disabled = !this.engine.canGoBack();

    // Update nav title with current page title
    this.navTitle.textContent = page.title || '';
  }

  /**
   * Transition to new content
   */
  transitionTo(newContent, type = 'fade', duration = 300) {
    // Shared with the studio preview via SimpleStoryTransitions for parity.
    if (typeof SimpleStoryTransitions !== 'undefined') {
      SimpleStoryTransitions.apply(this.pageContainer, newContent, type, duration);
    } else {
      this.pageContainer.innerHTML = '';
      this.pageContainer.appendChild(newContent);
    }
  }

  /**
   * Go back one page
   */
  goBack() {
    this.engine.goBack();
  }

  /**
   * #135: the Restart action for a resumed ending page. Reuses the reader's
   * choice-button styles and the nav restart's confirm-and-restart handler.
   */
  buildRestartAction() {
    const wrap = document.createElement('div');
    wrap.className = 'choices-block restart-action';
    const group = document.createElement('div');
    group.className = 'choices-buttons';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'page-button choice-button';
    btn.textContent = 'Restart';
    btn.addEventListener('click', () => { this.restart(); });
    group.appendChild(btn);
    wrap.appendChild(group);
    return wrap;
  }

  /**
   * Restart the game
   */
  async restart() {
    if (await SimpleStoryUtils.confirmDialog('Are you sure you want to restart? Your progress will be lost.', { confirmText: 'Restart', danger: true })) {
      this.engine.clearState();
      this.engine.restart();
      // #280: the HUD panel only rebuilds from onVariableChange, which
      // clearState/restart don't fire — refresh an open panel directly.
      if (this._hud) this._hud.refresh();
    }
  }

  /**
   * Toggle between light and dark theme
   */
  toggleTheme() {
    this.themeManager.toggle();
    this.updateThemeToggleIcon();
  }

  /**
   * Update the theme toggle button icon based on current theme
   */
  updateThemeToggleIcon() {
    const state = this.themeManager.getState();
    const lightIcon = this.themeToggle.querySelector('.theme-icon-light');
    const darkIcon = this.themeToggle.querySelector('.theme-icon-dark');

    if (state.effective === 'dark') {
      lightIcon.style.display = 'none';
      darkIcon.style.display = 'block';
    } else {
      lightIcon.style.display = 'block';
      darkIcon.style.display = 'none';
    }
  }

  /**
   * Handle variable change (can be overridden)
   */
  onVariableChange(key, value, allVariables) {
    // Override in subclass or options for custom behavior
  }

  /**
   * Load pages from external files
   */
  static async loadPagesFromFiles(urls) {
    try {
      const pages = await Promise.all(
        urls.map(async (url) => {
          const response = await fetch(url);
          if (!response.ok) {
            throw new Error(`Failed to load page: ${url} (${response.status})`);
          }
          return response.text();
        })
      );
      return pages;
    } catch (error) {
      console.error('Error loading pages:', error);
      SimpleStoryUtils.showErrorNotification('Failed to load story pages. Please check your connection and try again.');
      throw error;
    }
  }
}

// Global error boundary
if (typeof window !== 'undefined') {
  window.addEventListener('error', (event) => {
    console.error('Global error:', event.error);
    SimpleStoryUtils.showErrorNotification('Something went wrong. Please refresh the page.');
  });

  window.addEventListener('unhandledrejection', (event) => {
    console.error('Unhandled promise rejection:', event.reason);
    SimpleStoryUtils.showErrorNotification('An unexpected error occurred. Please try again.');
  });
}

// Export for module usage
if (typeof module !== 'undefined' && module.exports) {
  module.exports = SimpleStoryApp;
}
