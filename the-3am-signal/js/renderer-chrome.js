// Interaction block renderers for SimpleStoryRenderer (choices, Craigslist,
// marketplace listing, popup), split out of renderer.js for the 40 KB size
// budget. Loaded right after renderer.js by index.html and the exporter bundles.

(function attachChromeRenderers(SimpleStoryRenderer) {
  'use strict';

SimpleStoryRenderer.prototype.renderChoicesBlock = function (block) {
    const container = document.createElement('div');
    container.className = 'choices-block';

    // Optional prompt text
    if (block.prompt) {
      const prompt = document.createElement('p');
      prompt.className = 'choices-prompt';
      prompt.innerHTML = this.renderInlineText(block.prompt);
      container.appendChild(prompt);
    }

    // Button group
    const buttonGroup = document.createElement('div');
    buttonGroup.className = 'choices-buttons';

    (block.choices || []).forEach(choice => {
      // CUL-295: per-choice condition gating (reuse evaluateCondition, which
      // handles .expression and legacy .conditionType/.conditionValue). The
      // editor writes a flat `conditionExpr`; templates/programmatic authors may
      // pass a `condition` object.
      let allowed = true;
      if (choice.condition) allowed = this.evaluateCondition(choice.condition);
      else if (choice.conditionExpr) allowed = this.evaluateCondition({ expression: choice.conditionExpr });
      const lockedBehavior = choice.lockedBehavior || 'hide';
      if (!allowed && lockedBehavior === 'hide') return; // omit entirely

      const btn = document.createElement('button');
      btn.className = 'page-button choice-button';
      if (block.buttonColor) {
        btn.style.backgroundColor = block.buttonColor;
      }
      btn.innerHTML = this.renderInlineText(choice.text || 'Choice');

      if (!allowed) {
        // Locked but visible (lockedBehavior === 'disable').
        btn.disabled = true;
        btn.setAttribute('aria-disabled', 'true');
        btn.classList.add('choice-button--locked');
        buttonGroup.appendChild(btn);
        if (choice.lockedHint) {
          const hint = document.createElement('span');
          hint.className = 'choice-locked-hint';
          hint.textContent = choice.lockedHint;
          buttonGroup.appendChild(hint);
        }
        return;
      }

      btn.setAttribute('data-target', choice.target || '');
      // CUL-295: apply effects on click BEFORE navigation. Registered during
      // render (before attachNavigationHandlers), so it fires before the
      // delegated nav handler on the same element.
      if (Array.isArray(choice.effects) && choice.effects.length) {
        btn.addEventListener('click', () => this.engine.applyEffects(choice.effects));
      }
      buttonGroup.appendChild(btn);
    });

    container.appendChild(buttonGroup);
    return container;
};


SimpleStoryRenderer.prototype.renderCraigslistListingBlock = function (block) {
    const container = document.createElement('div');
    const category = block.category || 'for sale';

    // Add category-specific class for personals styling
    const isPersonals = category === 'missed connections' || category === 'casual encounters';
    container.className = isPersonals ? 'craigslist-listing craigslist-personals' : 'craigslist-listing';

    container.innerHTML = `
      <div class="craigslist-header">
        <span class="craigslist-category">${SimpleStoryUtils.escapeHtml(category)}</span>
        <span class="craigslist-location">${block.location ? `(${SimpleStoryUtils.escapeHtml(block.location)})` : ''}</span>
      </div>
      <h2 class="craigslist-title">${SimpleStoryUtils.escapeHtml(block.title || 'Listing')}</h2>
      <div class="craigslist-price">${SimpleStoryUtils.escapeHtml(block.price || '')}</div>
      <div class="craigslist-content">${this.renderInlineText(block.content || '')}</div>
      <div class="craigslist-actions">
        <span class="cl-action-btn cl-reply cl-action-reply">reply</span>
        <span class="cl-action-btn cl-action-save">★ save</span>
        <span class="cl-action-btn cl-action-share">share</span>
      </div>
      <div class="craigslist-footer">
        ${block.postId ? `<span class="craigslist-postid">post id: ${SimpleStoryUtils.escapeHtml(block.postId)}</span>` : ''}
        ${block.timestamp ? `<span class="craigslist-timestamp">posted: ${SimpleStoryUtils.escapeHtml(block.timestamp)}</span>` : ''}
      </div>
    `;

    this.attachBlockActions(container, 'craigslist-listing', block.actions, block.actionEffects);
    return container;
};


SimpleStoryRenderer.prototype.renderMarketplaceListingBlock = function (block) {
    const container = document.createElement('div');
    container.className = 'marketplace-listing';

    const productImage = block.image
      ? `<div class="marketplace-image"><img src="${this.getImageUrl(block.image)}" alt=""></div>`
      : '';

    const sellerAvatar = block.sellerAvatar
      ? `<img src="${this.getImageUrl(block.sellerAvatar)}" alt="" class="marketplace-seller-avatar">`
      : `<div class="marketplace-seller-avatar placeholder"></div>`;

    const conditionLabels = {
      'new': 'New',
      'like-new': 'Like New',
      'good': 'Good',
      'fair': 'Fair'
    };

    // Action icons
    const messageIcon = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
    const saveIcon = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>';
    const shareIcon = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" ' +
      'y1="6.51" x2="8.59" y2="10.49"/></svg>';
    const offerIcon = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>';

    const descriptionHtml = block.description
      ? `<div class="marketplace-description">${this.renderInlineText(block.description)}</div>`
      : '';

    container.innerHTML = `
      ${productImage}
      <div class="marketplace-info">
        <div class="marketplace-price">${SimpleStoryUtils.escapeHtml(block.price || '$0')}</div>
        <h3 class="marketplace-title">${SimpleStoryUtils.escapeHtml(block.title || 'Item')}</h3>
        <div class="marketplace-meta">
          ${block.location ? `<span class="marketplace-location">${SimpleStoryUtils.escapeHtml(block.location)}</span>` : ''}
          <span class="marketplace-condition">${conditionLabels[block.condition] || 'Good'}</span>
        </div>
        ${descriptionHtml}
      </div>
      <div class="marketplace-actions">
        <span class="mp-action-btn mp-message mp-action-message">${messageIcon} Message</span>
        <span class="mp-action-btn mp-offer mp-action-offer">${offerIcon} Make Offer</span>
        <div class="mp-actions-right">
          <span class="mp-action-btn mp-action-save">${saveIcon}</span>
          <span class="mp-action-btn mp-action-share">${shareIcon}</span>
        </div>
      </div>
      <div class="marketplace-seller">
        ${sellerAvatar}
        <span class="marketplace-seller-name">${SimpleStoryUtils.escapeHtml(block.sellerName || 'Seller')}</span>
      </div>
    `;

    this.attachBlockActions(container, 'marketplace-listing', block.actions, block.actionEffects);
    return container;
};


SimpleStoryRenderer.prototype.renderPopupBlock = function (block) {
    const container = document.createElement('div');
    const popupStyle = SimpleStoryUtils.sanitizeEnum(block.popupStyle, ['default', 'cookie', 'newsletter', 'alert', 'custom'], 'default');
    container.className = `popup-overlay popup-${popupStyle}`;

    // Apply custom overlay opacity
    if (block.overlayOpacity) {
      const opacity = parseFloat(block.overlayOpacity);
      if (!isNaN(opacity) && opacity >= 0 && opacity <= 1) {
        container.style.backgroundColor = `rgba(0, 0, 0, ${opacity})`;
      }
    }

    const closeX = block.showCloseX !== false
      ? `<button class="popup-close" aria-label="Close">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>`
      : '';

    // Build inline styles for secondary button
    let secondaryBtnStyle = '';
    const secondaryButtonColor = SimpleStoryUtils.sanitizeColor(block.secondaryButtonColor);
    if (secondaryButtonColor) {
      secondaryBtnStyle = ` style="background: ${SimpleStoryUtils.escapeHtml(secondaryButtonColor)}"`;
    }

    const secondaryBtn = block.secondaryButton
      ? `<button class="popup-btn popup-btn-secondary page-button" data-target="${SimpleStoryUtils.escapeHtml(block.secondaryTarget || '')}"${secondaryBtnStyle}>${SimpleStoryUtils.escapeHtml(block.secondaryButton)}</button>`
      : '';

    // Build inline styles for primary button
    let primaryBtnStyle = '';
    const primaryButtonColor = SimpleStoryUtils.sanitizeColor(block.primaryButtonColor);
    if (primaryButtonColor) {
      primaryBtnStyle = ` style="background: ${SimpleStoryUtils.escapeHtml(primaryButtonColor)}"`;
    }

    // Build modal styles
    let modalStyle = '';
    const modalStyles = [];
    const backgroundColor = SimpleStoryUtils.sanitizeColor(block.backgroundColor);
    const borderColor = SimpleStoryUtils.sanitizeColor(block.borderColor);
    if (backgroundColor) modalStyles.push(`background: ${backgroundColor}`);
    if (borderColor) modalStyles.push(`border: 2px solid ${borderColor}`);
    if (modalStyles.length > 0) modalStyle = ` style="${modalStyles.join('; ')}"`;

    // Build text color styles
    let titleStyle = '';
    let contentStyle = '';
    const textColor = SimpleStoryUtils.sanitizeColor(block.textColor);
    if (textColor) {
      titleStyle = ` style="color: ${SimpleStoryUtils.escapeHtml(textColor)}"`;
      contentStyle = ` style="color: ${SimpleStoryUtils.escapeHtml(textColor)}"`;
    }

    container.innerHTML = `
      <div class="popup-modal"${modalStyle}>
        ${closeX}
        <h2 class="popup-title"${titleStyle}>${SimpleStoryUtils.escapeHtml(block.title || '')}</h2>
        <div class="popup-content"${contentStyle}>${this.renderInlineText(block.content || '')}</div>
        <div class="popup-actions">
          <button class="popup-btn popup-btn-primary page-button" data-target="${SimpleStoryUtils.escapeHtml(block.buttonTarget || '')}"${primaryBtnStyle}>${SimpleStoryUtils.escapeHtml(block.buttonText || 'OK')}</button>
          ${secondaryBtn}
        </div>
      </div>
    `;

    const closeBtn = container.querySelector('.popup-close');
    if (closeBtn) {
      const hide = (e) => {
        if (e && typeof e.preventDefault === 'function') {
          e.preventDefault();
          e.stopPropagation();
        }
        container.hidden = true;
      };
      // Stop propagation so the X never triggers a block click action or the
      // page's click-to-reveal.
      closeBtn.addEventListener('click', hide);
    }

    // #303: a popup button with no target page closes the popup, the same way
    // the X does, so the default new popup ("OK", no target) stays dismissible
    // even with the X off. Delegated on the overlay: the button itself also
    // carries the page-button navigation handler, which no-ops on empty
    // targets.
    container.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('.popup-btn.page-button') : null;
      if (!btn || btn.getAttribute('data-target')) return;
      if (e && typeof e.preventDefault === 'function') {
        e.preventDefault();
        e.stopPropagation();
      }
      container.hidden = true;
    });

    this.attachBlockActions(container, 'popup', block.actions, block.actionEffects);
    return container;
};

})(typeof module !== 'undefined' && module.exports
  ? require('./renderer.js')
  : SimpleStoryRenderer);
