/**
 * SimpleStory page transitions (shared by the player and the studio preview).
 *
 * `apply(container, newContent, type, duration)` swaps the container's current
 * content for `newContent` using the chosen effect. Container-parameterized so
 * the player (SimpleStoryApp.pageContainer) and the live preview pane use the
 * exact same animation — what you author is what ships.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.SimpleStoryTransitions = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function fade(container, oldContent, newContent, duration) {
    newContent.style.opacity = '0';
    if (oldContent) {
      oldContent.style.transition = `opacity ${duration}ms ease`;
      oldContent.style.opacity = '0';
      trackTimer(setTimeout(() => {
          container.innerHTML = '';
          container.appendChild(newContent);
          requestAnimationFrame(() => {
            newContent.style.transition = `opacity ${duration}ms ease`;
            newContent.style.opacity = '1';
          });
        }, duration));
    } else {
      container.appendChild(newContent);
      requestAnimationFrame(() => {
        newContent.style.transition = `opacity ${duration}ms ease`;
        newContent.style.opacity = '1';
      });
    }
  }

  function slide(container, oldContent, newContent, duration) {
    newContent.style.transform = 'translateX(100%)';
    newContent.style.position = 'absolute';
    newContent.style.top = '0';
    newContent.style.left = '0';
    newContent.style.width = '100%';

    container.style.position = 'relative';
    container.style.overflow = 'hidden';
    container.appendChild(newContent);

    if (oldContent) {
      oldContent.style.transition = `transform ${duration}ms ease`;
    }

    requestAnimationFrame(() => {
      newContent.style.transition = `transform ${duration}ms ease`;
      newContent.style.transform = 'translateX(0)';
      if (oldContent) {
        oldContent.style.transform = 'translateX(-100%)';
      }
    });

    trackTimer(setTimeout(() => {
          if (oldContent) oldContent.remove();
          newContent.style.position = '';
          newContent.style.transform = '';
          newContent.style.transition = '';
          container.style.overflow = '';
        }, duration));
  }

  function glitch(container, oldContent, newContent, duration) {
    container.classList.add('glitch-transition');
    trackTimer(setTimeout(() => {
      container.innerHTML = '';
      container.appendChild(newContent);
      trackTimer(setTimeout(() => {
        container.classList.remove('glitch-transition');
      }, duration / 2));
    }, duration / 2));
  }

  function immediate(container, newContent) {
    container.innerHTML = '';
    container.appendChild(newContent);
  }

  // Crossfade with a blur — flashback / dream / memory feel.
  function dissolve(container, oldContent, newContent, duration) {
    const t = `opacity ${duration}ms ease, filter ${duration}ms ease`;
    newContent.style.opacity = '0';
    newContent.style.filter = 'blur(8px)';
    const reveal = () => requestAnimationFrame(() => {
      newContent.style.transition = t;
      newContent.style.opacity = '1';
      newContent.style.filter = 'blur(0)';
    });
    if (oldContent) {
      oldContent.style.transition = t;
      oldContent.style.opacity = '0';
      oldContent.style.filter = 'blur(8px)';
      trackTimer(setTimeout(() => { container.innerHTML = ''; container.appendChild(newContent); reveal(); }, duration));
    } else {
      container.appendChild(newContent);
      reveal();
    }
  }

  // New page scales up with a fade — dramatic focus / dream.
  function zoom(container, oldContent, newContent, duration) {
    const t = `opacity ${duration}ms ease, transform ${duration}ms ease`;
    newContent.style.opacity = '0';
    newContent.style.transform = 'scale(0.92)';
    const reveal = () => requestAnimationFrame(() => {
      newContent.style.transition = t;
      newContent.style.opacity = '1';
      newContent.style.transform = 'scale(1)';
    });
    if (oldContent) {
      oldContent.style.transition = t;
      oldContent.style.opacity = '0';
      oldContent.style.transform = 'scale(1.06)';
      trackTimer(setTimeout(() => { container.innerHTML = ''; container.appendChild(newContent); reveal(); }, duration));
    } else {
      container.appendChild(newContent);
      reveal();
    }
  }

  // Vertical slide. dir 'up' = new enters from the bottom; 'down' = from the top.
  function slideVertical(container, oldContent, newContent, duration, dir) {
    const enter = dir === 'down' ? '-100%' : '100%';
    const exit = dir === 'down' ? '100%' : '-100%';
    newContent.style.transform = `translateY(${enter})`;
    newContent.style.position = 'absolute';
    newContent.style.top = '0';
    newContent.style.left = '0';
    newContent.style.width = '100%';

    container.style.position = 'relative';
    container.style.overflow = 'hidden';
    container.appendChild(newContent);
    if (oldContent) oldContent.style.transition = `transform ${duration}ms ease`;

    requestAnimationFrame(() => {
      newContent.style.transition = `transform ${duration}ms ease`;
      newContent.style.transform = 'translateY(0)';
      if (oldContent) oldContent.style.transform = `translateY(${exit})`;
    });

    trackTimer(setTimeout(() => {
          if (oldContent) oldContent.remove();
          newContent.style.position = '';
          newContent.style.transform = '';
          newContent.style.transition = '';
          container.style.overflow = '';
        }, duration));
  }

  // Fade through black — cinematic scene-change punctuation.
  function cutToBlack(container, oldContent, newContent, duration) {
    const half = Math.max(1, Math.round(duration / 2));
    const restorePos = getComputedStyle(container).position === 'static';
    if (restorePos) container.style.position = 'relative';
    const overlay = document.createElement('div');
    overlay.className = 'ss-cut-overlay';
    overlay.style.cssText = 'position:absolute;inset:0;background:#000;opacity:0;z-index:6;pointer-events:none;transition:opacity ' + half + 'ms ease';
    container.appendChild(overlay);
    requestAnimationFrame(() => { overlay.style.opacity = '1'; });
    trackTimer(setTimeout(() => {
      if (oldContent) oldContent.remove();
      container.insertBefore(newContent, overlay); // new content under the black
      requestAnimationFrame(() => { overlay.style.opacity = '0'; });
      trackTimer(setTimeout(() => {
        overlay.remove();
        if (restorePos) container.style.position = '';
      }, half));
    }, half));
  }

  // Track active transition timers so a new transition can cancel a pending
  // one (Bug 11: rapid navigation caused timer collisions — the old transition's
  // setTimeout would fire mid-new-transition, flashing stale content or leaking
  // DOM nodes and overlay divs).
  const _timers = [];

  function trackTimer(id) { _timers.push(id); return id; }

  function cancelPending(container) {
    _timers.forEach(clearTimeout);
    _timers.length = 0;
    // Remove any leftover overlay divs from a cancelled cut-to-black.
    if (container) container.querySelectorAll('.ss-cut-overlay').forEach(el => el.remove());
  }

  // Make the outgoing page unclickable the moment a transition starts, so a
  // second tap during it cannot fire the old page's choice handlers again
  // (double effects, duplicate Back step).
  function lockOutgoing(oldContent) {
    if (!oldContent || !oldContent.style) return;
    oldContent.inert = true;
    oldContent.style.pointerEvents = 'none';
  }

  function apply(container, newContent, type = 'fade', duration = 300) {
    cancelPending(container);
    // Issue 248: a cancelled slide leaves the middle page in the container,
    // positioned absolute over the next page. Keep only the newest page child
    // (it becomes the outgoing page) and clear the styles the pending
    // transition left on it.
    while (container.children.length > 1) container.firstChild.remove();
    const kept = container.firstChild;
    if (kept && kept.style) {
      ['position', 'top', 'left', 'width', 'transform', 'opacity', 'filter', 'transition']
        .forEach((p) => { kept.style[p] = ''; });
    }
    container.style.overflow = '';
    container.classList.remove('glitch-transition');
    const oldContent = container.firstChild;
    lockOutgoing(oldContent);
    switch (type) {
      case 'slide': return slide(container, oldContent, newContent, duration);
      case 'slide-up': return slideVertical(container, oldContent, newContent, duration, 'up');
      case 'slide-down': return slideVertical(container, oldContent, newContent, duration, 'down');
      case 'dissolve': return dissolve(container, oldContent, newContent, duration);
      case 'zoom': return zoom(container, oldContent, newContent, duration);
      case 'cut-to-black': return cutToBlack(container, oldContent, newContent, duration);
      case 'glitch': return glitch(container, oldContent, newContent, duration);
      case 'none': return immediate(container, newContent);
      case 'fade':
      default: return fade(container, oldContent, newContent, duration);
    }
  }

  return { apply };
});
