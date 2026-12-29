/**
 * SimpleStory Renderer
 * Renders parsed page content into HTML
 */

// ss-279: one shared inline-link pattern (utils.js) — the same shape
// StoryValidator.js and Retarget.js scan and rename with. (The const name
// differs from utils.js's own: classic scripts share one top-level scope.)
const RENDERER_LINK_SOURCE = (typeof module !== 'undefined' && module.exports)
  ? require('./utils.js').inlineLinkSource
  : SimpleStoryUtils.inlineLinkSource;

class SimpleStoryRenderer {
  constructor(engine) {
    this.engine = engine;
    this.projectManager = null; // Set by studio for asset resolution

    // CUL-291: per-block typewriter text reveal. Default OFF so the Studio
    // live-preview (which re-renders on every keystroke) shows instant text.
    // The runtime player flips this on (see app.js).
    this.typewriterEnabled = false;
    this._typewriterTimers = [];
    this._typewriterFinishers = [];

    // Performance: Cache compiled regex patterns (used in renderInlineText)
    this.regexCache = {
      bold: /\*\*([^*]+)\*\*/g,
      italic: /\*([^*]+)\*/g,
      // Negative lookbehind so we don't match inside emails (e.g. user@example, page#2)
      mention: /(?<!\w)@(\w+)/g,
      // Also skip a '#' that opens an HTML entity: an apostrophe is escaped to
      // &#39;, and its '#39' is not a hashtag.
      hashtag: /(?<![\w&])#(\w+)/g,
      // Shared source (utils.js): the target allows one level of nested
      // brackets, so `dice(20)` in a target survives.
      link: new RegExp(RENDERER_LINK_SOURCE, 'g'),
      variable: /\{\{(\w+)\}\}/g
    };

    // The action table lives in src/block-actions.js — one source shared with
    // the agent's block-types tool and the docs test (issue #80).
    this.actionSelectors = SimpleStoryBlockActions.selectors;
  }

  /**
   * Set project manager for asset resolution
   */
  setProjectManager(projectManager) {
    this.projectManager = projectManager;
  }

  /**
   * Resolve asset:// URLs to data URLs
   */
  resolveAssetUrl(url) {
    if (!url || !url.startsWith('asset://')) {
      return url;
    }
    if (!this.projectManager) {
      return url;
    }
    const assetId = url.slice(8); // Remove 'asset://' prefix
    const asset = this.projectManager.getAsset(assetId);
    if (asset) {
      return asset.data; // Return base64 data URL
    }
    return url;
  }

  /**
   * Render a complete page
   */
  render(page) {
    // CUL-291: cancel any in-progress typewriter reveals from a previous page
    // so navigating away never leaves dangling timers or overlapping typing.
    this.clearTypewriters();

    const container = document.createElement('div');
    container.className = 'simplestory-page';
    container.setAttribute('data-page-id', page.id);

    const content = document.createElement('div');
    content.className = 'template-content';

    // CUL-291: collect skip-to-end finishers for any blocks that animate, so a
    // single click/tap anywhere in the page completes all reveals immediately.
    this._typewriterFinishers = [];
    this._revealCtx = null;

    // Progressive reveal: steps are marked directly in the DOM (block elements
    // and, for conversation-reveal message blocks, individual message elements)
    // so the controller walks a flat, document-order list. When nothing is
    // marked the page renders exactly as before.
    const mode = this.resolveRevealMode(page);

    page.blocks.forEach((block, i) => {
      const el = this.renderBlock(block);
      // Some block types (conditional, transition, ambient) return a
      // DocumentFragment, which has no setAttribute/classList. Only real
      // elements can be tagged, hidden, or animated.
      if (el && el.nodeType === 1) {
        el.setAttribute('data-block-index', String(i));

        if (this.usesConversationReveal(block, mode)) {
          // The wrapper stays visible; its messages become the reveal steps.
          this.applyConversationReveal(el, block);
        } else {
          const effReveal = this.effectiveReveal(block, page);
          const isStep = effReveal === 'on-advance' &&
            SimpleStoryRenderer.NON_REVEALABLE_TYPES.indexOf(block.type) === -1;
          if (isStep) {
            el.classList.add('reveal-hidden');
            this.markRevealStep(el, this.effectiveAnimation(block, 'on-advance'),
              block.advanceMs, SimpleStoryRenderer.INTERACTIVE_TYPES.indexOf(block.type) !== -1);
          } else if (this.typewriterEnabled) {
            // With-page block with an explicit/effective entrance animation:
            // play it on load (instant in the live editor preview where
            // typewriterEnabled is off, to avoid replay on every keystroke).
            const fin = this.playEntrance(el, this.effectiveAnimation(block, 'with-page'), block);
            if (fin) this._typewriterFinishers.push(fin.finish);
          }
        }
      }
      content.appendChild(el);
    });

    container.appendChild(content);

    // Attach click handlers for navigation
    this.attachNavigationHandlers(container);

    const stepEls = content.querySelectorAll('[data-reveal-step]');
    if (stepEls.length > 0) {
      this.setupReveal(container, content, stepEls);
    } else if (this._typewriterFinishers.length > 0) {
      // CUL-291: if anything is animating, wire a one-shot skip-to-end listener.
      const skip = () => this.skipTypewriters();
      container.addEventListener('click', skip, { once: true });
    }

    return container;
  }

  // True when a message block should reveal message-by-message rather than as a
  // single unit: any mode except all-at-once, and either the block opts in or
  // the page forces sequential reveal.
  usesConversationReveal(block, mode) {
    return block && block.type === 'message' && Array.isArray(block.messages) &&
      block.messages.length > 0 && mode !== 'all-at-once' &&
      (block.conversationReveal === true || mode === 'sequential');
  }

  markRevealStep(el, anim, advanceMs, blocking) {
    el.setAttribute('data-reveal-step', '1');
    el.setAttribute('data-reveal-anim', anim || 'none');
    if (advanceMs > 0) el.setAttribute('data-reveal-advance-ms', String(advanceMs));
    if (blocking) el.setAttribute('data-reveal-blocking', '1');
  }

  // Hide each message in a conversation-reveal block and mark it as a step (or
  // group it with the previous step). Animation defaults by direction:
  // incoming -> typing indicator, outgoing -> pop-in.
  applyConversationReveal(wrapper, block) {
    const msgEls = wrapper.querySelectorAll('.chat-message');
    block.messages.forEach((msg, i) => {
      const el = msgEls[i];
      if (!el) return;
      const anim = (msg && msg.animateIn) ||
        (msg && msg.direction === 'outgoing' ? 'popin' : 'typing');
      el.classList.add('reveal-hidden');
      el.setAttribute('data-reveal-anim', anim);
      if (msg && msg.advanceMs > 0) el.setAttribute('data-reveal-advance-ms', String(msg.advanceMs));
      if (msg && msg.reveal === 'with-previous' && i > 0) {
        el.setAttribute('data-reveal-with-previous', '1');
      } else {
        el.setAttribute('data-reveal-step', '1');
      }
    });
  }

  /**
   * CUL-291: Animate plain text into an element character-by-character, then
   * swap in the final (markup-aware) HTML so bold/links/variables finalize.
   * Returns a finisher that completes the reveal immediately when invoked.
   */
  typeText(element, plainText, finalHtml, speed) {
    const step = (typeof speed === 'number' && speed > 0) ? speed : 25;
    element.classList.add('typewriter-typing');
    element.textContent = '';

    let done = false;
    let i = 0;
    let timer = null;

    const finish = () => {
      if (done) return;
      done = true;
      if (timer !== null) {
        clearTimeout(timer);
        const idx = this._typewriterTimers.indexOf(timer);
        if (idx !== -1) this._typewriterTimers.splice(idx, 1);
        timer = null;
      }
      element.classList.remove('typewriter-typing');
      element.innerHTML = finalHtml;
    };

    const tick = () => {
      if (done) return;
      // Remove the just-fired timer from the tracked list.
      const idx = this._typewriterTimers.indexOf(timer);
      if (idx !== -1) this._typewriterTimers.splice(idx, 1);

      if (i >= plainText.length) {
        finish();
        return;
      }
      i++;
      element.textContent = plainText.slice(0, i);
      timer = setTimeout(tick, step);
      this._typewriterTimers.push(timer);
    };

    timer = setTimeout(tick, step);
    this._typewriterTimers.push(timer);

    return finish;
  }

  /**
   * CUL-291: Cancel every in-progress typewriter timer (without finalizing).
   */
  clearTypewriters() {
    if (this._typewriterTimers) {
      this._typewriterTimers.forEach(t => clearTimeout(t));
    }
    this._typewriterTimers = [];
    this._typewriterFinishers = [];
    this._revealCtx = null;
  }

  /**
   * CUL-291: Complete all in-progress reveals immediately (skip-to-end).
   */
  skipTypewriters() {
    const finishers = this._typewriterFinishers || [];
    this._typewriterFinishers = [];
    finishers.forEach(f => {
      try { f(); } catch (e) { /* element may be detached; ignore */ }
    });
  }

  /**
   * CUL-291: Should this block use the typewriter reveal right now?
   */
  shouldTypewrite(block) {
    if (!block || !block.typewriter || !this.typewriterEnabled) return false;
    const reduced = typeof window !== 'undefined' && window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    return !reduced;
  }

  // ---- Progressive reveal & entrance-animation resolution -----------------

  resolveRevealMode(page) {
    return (page && page.revealMode) || 'per-block';
  }

  effectiveReveal(block, page) {
    const mode = this.resolveRevealMode(page);
    if (mode === 'all-at-once') return 'with-page';
    if (mode === 'sequential') return 'on-advance';
    return block && block.reveal === 'on-advance' ? 'on-advance' : 'with-page';
  }

  effectiveAnimation(block, reveal) {
    if (block && typeof block.animateIn === 'string' && block.animateIn) return block.animateIn;
    if (block && block.typewriter === true) return 'typewriter';
    if (reveal === 'on-advance') return SimpleStoryRenderer.DEFAULT_ANIMATION_BY_TYPE[block.type] || 'none';
    return 'none';
  }

  computeRevealSteps(page) {
    if (!page || !Array.isArray(page.blocks)) return [];
    const steps = [];
    page.blocks.forEach((block, i) => {
      // Logic/effect blocks render to a DocumentFragment (no hideable element),
      // so they can't be reveal steps — skip them even when revealMode forces
      // 'sequential', otherwise they'd silently consume a reader click.
      if (block && SimpleStoryRenderer.NON_REVEALABLE_TYPES.indexOf(block.type) !== -1) return;
      if (this.effectiveReveal(block, page) === 'on-advance') steps.push(i);
    });
    return steps;
  }

  // During reveal render, on-advance blocks animate on reveal, not at load.
  shouldTypewriteNow(block, index) {
    if (this._renderRevealIndex !== null && this._renderRevealIndex !== undefined &&
        this._renderRevealIndex === index) return false;
    if (this.shouldTypewrite(block)) return true;
    const reduced = typeof window !== 'undefined' && window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    return this.typewriterEnabled && !reduced &&
      this.effectiveAnimation(block, 'with-page') === 'typewriter';
  }

  isInteractiveRevealTarget(el) {
    return !!(el && el.closest && el.closest(
      'a, button, input, select, textarea, .choices-option, .message-send-btn, [data-action-target], [data-choice]'
    ));
  }

  // Apply an entrance animation to an already-visible element. Shared by the
  // reveal controller (on-advance) and the page-load path (with-page blocks
  // that set an explicit "Animate in"). Returns a finisher or null.
  playEntrance(element, anim, block) {
    const reduced = typeof window !== 'undefined' && window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!anim || anim === 'none' || reduced) return null;

    if (anim === 'typewriter') {
      const target = element.querySelector('.reveal-tw-target') || element;
      const plain = target.getAttribute('data-tw-text') || target.textContent || '';
      const html = this.renderInlineText(plain);
      const finish = this.typeText(target, plain, html, block && block.typewriterSpeed);
      let done = false;
      return { finish: () => { done = true; finish(); }, isDone: () => done };
    }

    if (anim === 'typing') {
      // For a text-message block, replicate the iMessage typing indicator: a
      // gray incoming bubble with three pulsing dots, shown IN the conversation
      // (before the input row) — not a generic pill near the text box.
      if (element.classList && element.classList.contains('chat-message-wrapper')) {
        return this.typingIndicatorChat(element);
      }
      // Single message in a conversation reveal: show the typing bubble in this
      // message's place, then the real bubble.
      if (element.classList && element.classList.contains('chat-message')) {
        return this.typingIndicatorMessage(element);
      }
      // Generic fallback (dialogue / other blocks): a small dots pill.
      const real = element.querySelector('.message-content, .dialogue-text') || element;
      const prevVis = real.style.visibility;
      real.style.visibility = 'hidden';
      const dots = document.createElement('div');
      dots.className = 'reveal-typing';
      dots.innerHTML = '<span></span><span></span><span></span>';
      element.appendChild(dots);
      let done = false;
      let timer = null;
      const finish = () => {
        if (done) return;
        done = true;
        if (timer) {
          clearTimeout(timer);
          const i = this._typewriterTimers.indexOf(timer);
          if (i !== -1) this._typewriterTimers.splice(i, 1);
        }
        if (dots.parentNode) dots.parentNode.removeChild(dots);
        real.style.visibility = prevVis || '';
      };
      timer = setTimeout(finish, 900);
      this._typewriterTimers.push(timer);
      return { finish, isDone: () => done };
    }

    // CSS animations (popin / fadeslide): add class; finisher clears it.
    const cls = anim === 'popin' ? 'anim-popin' : 'anim-fadeslide';
    element.classList.add(cls);
    let done = false;
    const finish = () => { if (done) return; done = true; element.classList.remove(cls); };
    if (element.addEventListener) element.addEventListener('animationend', finish, { once: true });
    return { finish, isDone: () => done };
  }

  // iMessage-style typing indicator for a .chat-message-wrapper: hide the real
  // messages, show a gray incoming bubble with three pulsing dots inside the
  // conversation (above the input row), then reveal the messages.
  typingIndicatorChat(wrapper) {
    const input = wrapper.querySelector('.message-input-container');
    const msgs = [];
    const list = wrapper.querySelectorAll('.chat-message');
    for (let i = 0; i < list.length; i++) msgs.push(list[i]);
    const prevDisplay = msgs.map(m => m.style.display);
    msgs.forEach(m => { m.style.display = 'none'; });

    const typing = document.createElement('div');
    typing.className = 'chat-message incoming first-in-group last-in-group typing-indicator-msg';
    typing.innerHTML = '<div class="message-content"><div class="message-bubble typing-bubble">' +
      '<span class="typing-dot"></span><span class="typing-dot"></span><span class="typing-dot"></span></div></div>';
    if (input) wrapper.insertBefore(typing, input); else wrapper.appendChild(typing);

    let done = false;
    let timer = null;
    const finish = () => {
      if (done) return;
      done = true;
      if (timer) {
        clearTimeout(timer);
        const i = this._typewriterTimers.indexOf(timer);
        if (i !== -1) this._typewriterTimers.splice(i, 1);
      }
      if (typing.parentNode) typing.parentNode.removeChild(typing);
      msgs.forEach((m, idx) => { m.style.display = prevDisplay[idx] || ''; });
    };
    timer = setTimeout(finish, 1400);
    this._typewriterTimers.push(timer);
    return { finish, isDone: () => done };
  }

  // stepEls: a NodeList/array of elements marked with data-reveal-step, in
  // document order (block elements and/or individual conversation messages).
  // Per-message typing indicator: hide this message's real bubble, show a
  // typing bubble in its place (avatar/sender stay), then restore.
  typingIndicatorMessage(messageEl) {
    const contentEl = messageEl.querySelector('.message-content') || messageEl;
    const realBubble = contentEl.querySelector('.message-bubble');
    if (realBubble) realBubble.style.display = 'none';
    const typing = document.createElement('div');
    typing.className = 'message-bubble typing-bubble';
    typing.innerHTML = '<span class="typing-dot"></span><span class="typing-dot"></span><span class="typing-dot"></span>';
    if (realBubble) contentEl.insertBefore(typing, realBubble); else contentEl.appendChild(typing);

    let done = false;
    let timer = null;
    const finish = () => {
      if (done) return;
      done = true;
      if (timer) {
        clearTimeout(timer);
        const i = this._typewriterTimers.indexOf(timer);
        if (i !== -1) this._typewriterTimers.splice(i, 1);
      }
      if (typing.parentNode) typing.parentNode.removeChild(typing);
      if (realBubble) realBubble.style.display = '';
    };
    timer = setTimeout(finish, 1200);
    this._typewriterTimers.push(timer);
    return { finish, isDone: () => done };
  }

  // stepEls: a NodeList/array of elements marked with data-reveal-step, in
  // document order (block elements and/or individual conversation messages).
  setupReveal(container, content, stepEls) {
    const steps = Array.prototype.slice.call(stepEls);
    const ctx = { steps, next: 0, active: null, blocked: false, timer: null };
    this._revealCtx = ctx;

    const indicator = document.createElement('div');
    indicator.className = 'reveal-continue';
    indicator.textContent = '▾';
    indicator.setAttribute('aria-hidden', 'true');
    container.appendChild(indicator);

    const updateIndicator = () => {
      indicator.style.display = ctx.next < ctx.steps.length ? '' : 'none';
    };

    const revealEl = (el) => {
      el.classList.remove('reveal-hidden');
      return this.playEntrance(el, el.getAttribute('data-reveal-anim') || 'none', null);
    };

    const scheduleAuto = (ms) => {
      ctx.timer = setTimeout(() => {
        ctx.timer = null;
        // Auto-advance: finish the current entrance animation if still running,
        // then reveal the next step (unlike a click, it always progresses).
        if (ctx.active && !ctx.active.isDone()) ctx.active.finish();
        revealNext();
      }, ms);
      this._typewriterTimers.push(ctx.timer);
    };

    const revealNext = () => {
      if (ctx.next >= ctx.steps.length) return;
      const el = ctx.steps[ctx.next++];
      ctx.active = revealEl(el);
      // Reveal any messages grouped with this step ("appear with previous").
      let sib = el.nextElementSibling;
      while (sib && sib.getAttribute && sib.getAttribute('data-reveal-with-previous') === '1') {
        revealEl(sib);
        sib = sib.nextElementSibling;
      }
      ctx.blocked = el.getAttribute('data-reveal-blocking') === '1';
      const ms = parseInt(el.getAttribute('data-reveal-advance-ms') || '0', 10);
      if (!ctx.blocked && ms > 0) scheduleAuto(ms);
      updateIndicator();
    };

    const advance = () => {
      if (ctx.timer) { clearTimeout(ctx.timer); ctx.timer = null; }
      if (ctx.active && !ctx.active.isDone()) { ctx.active.finish(); return; }
      if (ctx.blocked) return; // interactive hard stop — reader must use the control
      revealNext();
    };

    container.addEventListener('click', (e) => {
      if (this.isInteractiveRevealTarget(e.target)) return; // let the control act
      advance();
    });

    updateIndicator();
    revealNext(); // reveal the first step immediately
  }

  /**
   * Render inline text with markdown-like formatting
   */
  renderInlineText(text) {
    if (!text) return '';

    let html = SimpleStoryUtils.escapeHtml(text);

    // Links [text](target) — set aside FIRST, before bold and italic, so a
    // `*` in the target (random weights) is not rewritten into emphasis, and
    // before mention/hashtag so that @/# inside a link label aren't wrapped in
    // a nested span, and so the generated anchor markup isn't re-scanned by
    // later replacements. The label gets bold/italic and {{var}} interpolation
    // here; the target is kept raw (only escaped).
    const links = [];
    html = html.replace(this.regexCache.link, (match, label, target) => {
      const token = `\x00LINK${links.length}\x00`;
      const inner = label
        .replace(this.regexCache.bold, '<strong>$1</strong>')
        .replace(this.regexCache.italic, '<em>$1</em>')
        .replace(this.regexCache.variable, (m, varName) => {
          return SimpleStoryUtils.escapeHtml(String(this.engine.getVariable(varName, '')));
        });
      links.push(`<a href="#" class="page-link" data-target="${SimpleStoryUtils.escapeHtml(target)}">${inner}</a>`);
      return token;
    });

    // Performance: Use cached regex patterns instead of recreating on each call
    // Bold
    html = html.replace(this.regexCache.bold, '<strong>$1</strong>');

    // Italic
    html = html.replace(this.regexCache.italic, '<em>$1</em>');

    // Mentions (lookbehind in the pattern skips emails like user@example)
    html = html.replace(this.regexCache.mention, '<span class="mention">@$1</span>');

    // Hashtags
    html = html.replace(this.regexCache.hashtag, '<span class="hashtag">#$1</span>');

    // Variable interpolation {{var}}
    html = html.replace(this.regexCache.variable, (match, varName) => {
      return SimpleStoryUtils.escapeHtml(String(this.engine.getVariable(varName, '')));
    });

    // Restore extracted links
    html = html.replace(/\x00LINK(\d+)\x00/g, (match, i) => links[Number(i)]);

    return html;
  }

  /**
   * Render a block of content
   */
  renderBlock(block) {
    // The `action` string is the source of truth — ALWAYS re-derive the parsed
    // `actions` map. (Caching it once meant later-added action targets were
    // ignored: only the first-set action navigated.)
    if (block.action) {
      block.actions = this.parseActionString(block.action);
    } else if (block.actions) {
      delete block.actions;
    }

    const element = document.createElement('div');
    element.className = `block block-${block.type}`;

    switch (block.type) {
      case 'heading': {
        const heading = document.createElement(`h${SimpleStoryUtils.sanitizeEnum(Number(block.level), [1, 2, 3, 4, 5, 6], 1)}`);
        // Tag as a typewriter target + carry the raw text so the entrance
        // animation (run from render()) can type it; render final content now.
        heading.classList.add('reveal-tw-target');
        heading.setAttribute('data-tw-text', SimpleStoryUtils.escapeAttr(block.content || ''));
        heading.innerHTML = this.renderInlineText(block.content);
        return heading;
      }

      case 'paragraph': {
        const p = document.createElement('p');
        p.classList.add('reveal-tw-target');
        p.setAttribute('data-tw-text', SimpleStoryUtils.escapeAttr(block.content || ''));
        p.innerHTML = this.renderInlineText(block.content);
        return p;
      }

      case 'hr':
        return document.createElement('hr');

      case 'image':
        const img = document.createElement('img');
        img.src = this.getImageUrl(block.src);
        img.alt = block.alt || '';
        img.className = 'content-image';
        img.onerror = () => {
          img.src = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="100" height="100"%3E%3Crect fill="%23ddd" width="100" height="100"/%3E%3Ctext x="50%25" y="50%25" fill="%23999" text-anchor="middle" dominant-baseline="middle" font-family="system-ui"%3EImage not found%3C/text%3E%3C/svg%3E';
          img.alt = 'Image failed to load';
        };
        return img;

      case 'button':
        const btn = document.createElement('button');
        btn.className = 'page-button';
        btn.setAttribute('data-target', block.target);
        if (block.buttonColor) {
          btn.style.backgroundColor = block.buttonColor;
        }
        btn.innerHTML = this.renderInlineText(block.text);
        // CUL: apply variable effects on press, before navigation. Registered
        // during render (before attachNavigationHandlers), so it fires first.
        if (Array.isArray(block.effects) && block.effects.length) {
          btn.addEventListener('click', () => this.engine.applyEffects(block.effects));
        }
        return btn;

      case 'link':
        const link = document.createElement('a');
        link.href = '#';
        link.className = 'page-link standalone-link';
        link.setAttribute('data-target', block.target);
        link.innerHTML = this.renderInlineText(block.text);
        if (Array.isArray(block.effects) && block.effects.length) {
          link.addEventListener('click', () => this.engine.applyEffects(block.effects));
        }
        return link;

      case 'social-post':
      case 'tweet': // Legacy alias
        return this.renderSocialPostBlock(block);

      case 'post':
        return this.renderPostBlock(block);

      case 'profile':
        return this.renderProfileBlock(block);

      case 'article':
        return this.renderArticleBlock(block);

      case 'email':
        return this.renderEmailBlock(block);

      case 'message':
        return this.renderMessageBlock(block);

      case 'dialogue':
        return this.renderDialogueBlock(block);

      case 'card':
        return this.renderCardBlock(block);

      case 'notification':
        return this.renderNotificationBlock(block);

      case 'story':
        return this.renderStoryBlock(block);

      case 'forum-post':
        return this.renderForumPostBlock(block);

      case 'lock-notification':
        return this.renderLockNotificationBlock(block);

      case 'facebook-post':
        return this.renderFacebookPostBlock(block);

      case 'facebook-event':
        return this.renderFacebookEventBlock(block);

      case 'sidebar-ad':
        return this.renderSidebarAdBlock(block);

      case 'youtube-video':
      case 'video':
        return this.renderVideoBlock(block);

      case 'polymarket':
        return this.renderPolymarketBlock(block);

      case 'steam-patch-notes':
        return this.renderSteamPatchNotesBlock(block);

      case 'podcast':
        return this.renderPodcastBlock(block);

      case 'search-results':
        return this.renderSearchResultsBlock(block);

      case 'embed':
        return this.renderEmbedBlock(block);

      case 'irc-chat':
        return this.renderIrcChatBlock(block);

      case 'nextdoor-post':
        return this.renderNextdoorPostBlock(block);

      case 'craigslist-listing':
        return this.renderCraigslistListingBlock(block);

      case 'marketplace-listing':
        return this.renderMarketplaceListingBlock(block);

      case 'popup':
        return this.renderPopupBlock(block);

      case 'conditional':
        return this.renderConditionalBlock(block);

      case 'choices':
        return this.renderChoicesBlock(block);

      case 'ambient':
        return this.renderAmbientBlock(block);

      case 'transition':
        // Transitions are handled elsewhere
        return document.createDocumentFragment();

      default:
        element.innerHTML = this.renderInlineText(block.content || '');
        return element;
    }
  }

  /**
   * Check if a conditional should be shown
   */
  evaluateCondition(block) {
    if (block.expression !== undefined) {
      // An empty/cleared condition means "no conditions — always shown"
      // (matches the builder's copy). run('') would throw, so short-circuit.
      if (!String(block.expression).trim()) return true;
      try {
        return !!SimpleStoryExpression.run(block.expression, {
          getVariable: (k) => this.engine.getVariable(k),
          hasVisited: (p) => this.engine.hasVisited(p),
          // Conditions re-evaluate on every render, so a dice()/random() here
          // re-rolls each time (docs: roll into a variable, then test it).
          random: typeof this.engine.random === 'function' ? () => this.engine.random() : undefined,
        });
      } catch (e) {
        console.warn('[SimpleStory] skipped bad condition "' + block.expression + '":', e.message);
        return false;
      }
    }
    // Legacy fallback (older parsed blocks)
    switch (block.conditionType) {
      case 'visited': return this.engine.hasVisited(block.conditionValue);
      case 'not-visited': return !this.engine.hasVisited(block.conditionValue);
      case 'variable-true': return !!this.engine.getVariable(block.conditionValue);
      case 'variable-false': return !this.engine.getVariable(block.conditionValue);
      default: return true;
    }
  }

  renderConditionalBlock(block) {
    const fragment = document.createDocumentFragment();

    if (this.evaluateCondition(block)) {
      // Prefer the structured `children` array (authored in the editor); fall
      // back to parsing the legacy DSL `content` string (imported stories).
      if (Array.isArray(block.children)) {
        block.children.forEach(child => {
          fragment.appendChild(this.renderBlock(child));
        });
      } else if (block.content) {
        SimpleStoryParser.parseBody(block.content).forEach(innerBlock => {
          fragment.appendChild(this.renderBlock(innerBlock));
        });
      }
    } else if (Array.isArray(block.otherwiseChildren)) {
      // Optional "Otherwise" (else) branch — rendered when the condition is false.
      block.otherwiseChildren.forEach(child => {
        fragment.appendChild(this.renderBlock(child));
      });
    }

    return fragment;
  }

  // Block renderers: split into renderer-social.js, renderer-feeds.js,
  // renderer-media.js and renderer-chrome.js (loaded right after this file).


  /**
   * Attach click handlers for navigation elements
   */
  attachNavigationHandlers(container) {
    // Handle buttons
    container.querySelectorAll('.page-button').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const target = btn.getAttribute('data-target');
        if (!target) {
          console.warn('[SimpleStory] Button has no target page set');
          return;
        }
        this.handleNavigation(target);
      });
    });

    // Handle links
    container.querySelectorAll('.page-link').forEach(link => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        const target = link.getAttribute('data-target');
        if (!target) {
          console.warn('[SimpleStory] Link has no target page set');
          return;
        }
        this.handleNavigation(target);
      });
    });
  }

  /**
   * Handle navigation to a target
   */
  handleNavigation(target) {
    let { pageId, assignments } = this.engine.parseNavigationLink(target);

    if (!pageId) {
      console.warn('[SimpleStory] No valid page ID to navigate to');
      return;
    }

    pageId = this.engine.resolveRandomTarget(pageId);

    if (!this.engine.pages.has(pageId)) {
      console.error('[SimpleStory] Page not found:', pageId);
      return;
    }

    this.engine.goTo(pageId, { assignments });
  }

  /**
   * Attach action handlers to interactive elements within a block
   */
  attachBlockActions(element, blockType, actions, actionEffects = {}) {
    if (!actions) return;

    const selectors = this.actionSelectors[blockType] || {};

    // #67: these actions are mouse/touch only otherwise — give keyboard
    // users the same trigger (Space must not scroll the page).
    const keyboardActivate = (handler) => (e) => {
      // Only the actionable element itself activates it; a keydown on a
      // control or text field inside a clickable block must neither fire the
      // block's action nor swallow the keystroke.
      if (e.target !== e.currentTarget) return;
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      handler(e);
    };

    for (const [actionName, target] of Object.entries(actions)) {
      if (actionName === 'click') {
        // Special case: make entire block clickable
        element.classList.add('block-clickable');
        element.setAttribute('role', 'button');
        element.setAttribute('tabindex', '0');
        element.style.cursor = 'pointer';
        const onActivate = (e) => {
          // Don't trigger if clicking on existing buttons/links
          if (e.target.closest('.page-button, .page-link, .interactive-action')) {
            return;
          }
          e.preventDefault();
          this.updateVisualState(element, blockType, actionName);
          if (actionEffects && actionEffects[actionName]) this.engine.applyEffects(actionEffects[actionName]);
          this.handleNavigation(target);
        };
        element.addEventListener('click', onActivate);
        element.addEventListener('keydown', keyboardActivate(onActivate));
      } else {
        // Look up selector for this action; patterned names (polymarket
        // bet<N>) resolve through the table's patterns
        const selector = selectors[actionName] || this.patternedSelector(blockType, actionName);
        if (selector) {
          const actionElement = element.querySelector(selector);
          if (actionElement) {
            actionElement.classList.add('interactive-action');
            actionElement.setAttribute('role', 'button');
            actionElement.setAttribute('tabindex', '0');
            actionElement.style.cursor = 'pointer';
            const onActivate = (e) => {
              e.preventDefault();
              e.stopPropagation();
              this.updateVisualState(actionElement, blockType, actionName);
              if (actionEffects && actionEffects[actionName]) this.engine.applyEffects(actionEffects[actionName]);
              this.handleNavigation(target);
            };
            actionElement.addEventListener('click', onActivate);
            actionElement.addEventListener('keydown', keyboardActivate(onActivate));
          }
        }
      }
    }
  }

  /**
   * Resolve a patterned action name (e.g. polymarket bet2 via the bet<N>
   * pattern) to its selector, or null when no pattern matches
   */
  patternedSelector(blockType, actionName) {
    const patterns = (SimpleStoryBlockActions.patterns && SimpleStoryBlockActions.patterns[blockType]) || [];
    for (const pattern of patterns) {
      const match = actionName.match(new RegExp('^' + pattern.name.replace(/<N>/g, '(\\d+)') + '$'));
      if (match) return pattern.selector.replace(/<N>/g, match[1]);
    }
    return null;
  }

  /**
   * Update visual state of an element after interaction
   */
  updateVisualState(element, blockType, actionName) {
    // Add activated class for CSS styling
    element.classList.add('interaction-activated');

    // Action-specific visual feedback
    switch (actionName) {
      case 'like':
        element.classList.add('liked');
        break;
      case 'upvote':
        element.classList.add('upvoted');
        break;
      case 'downvote':
        element.classList.add('downvoted');
        break;
      case 'repost':
        element.classList.add('reposted');
        break;
      case 'heart':
        element.classList.add('hearted');
        break;
      case 'play':
        element.classList.add('played');
        break;
    }
  }

  /**
   * Get a safe image URL (resolves asset:// and escapes)
   */
  getImageUrl(url) {
    if (!url) return '';
    const resolved = this.resolveAssetUrl(url);
    return SimpleStoryUtils.escapeHtml(SimpleStoryUtils.sanitizeUrl(resolved));
  }

  /**
   * Parse action string (e.g., "share->page-3, save->page-3") into an actions object
   */
  parseActionString(actionStr) {
    const actions = {};
    if (!actionStr) return actions;

    actionStr.split(',').forEach(part => {
      const trimmed = part.trim();
      if (!trimmed) return;

      // Match format: actionName->targetPage
      const match = trimmed.match(/^(\w+)->(.+)$/);
      if (match) {
        actions[match[1]] = match[2];
      }
    });

    return actions;
  }
}

// Progressive-reveal config: default entrance animation per block type. Types
// not listed resolve to 'none'. Only applied when a block is actually revealed
// on-advance (or explicitly opted in) — see effectiveAnimation().
SimpleStoryRenderer.DEFAULT_ANIMATION_BY_TYPE = {
  dialogue: 'typewriter', message: 'typing', heading: 'fadeslide', paragraph: 'fadeslide',
  image: 'fadeslide', card: 'fadeslide', 'social-post': 'fadeslide', post: 'fadeslide',
  'forum-post': 'fadeslide', article: 'fadeslide'
};
// Block types that act as hard stops during reveal (reader must interact).
SimpleStoryRenderer.INTERACTIVE_TYPES = ['button', 'link', 'choices'];
// Block types that render to a DocumentFragment (logic/effects) and therefore
// cannot be progressively revealed — excluded from reveal steps.
SimpleStoryRenderer.NON_REVEALABLE_TYPES = ['conditional', 'transition', 'ambient'];

// Export for module usage
if (typeof module !== 'undefined' && module.exports) {
  module.exports = SimpleStoryRenderer;
  require('./block-actions.js');
  // The block renderer splits attach their methods to the class; the circular
  // require is safe because exports is set first.
  require('./renderer-social.js');
  require('./renderer-feeds.js');
  require('./renderer-media.js');
  require('./renderer-chrome.js');
}
