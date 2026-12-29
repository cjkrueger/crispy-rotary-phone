// Text and feed block renderers for SimpleStoryRenderer (article, email,
// dialogue, message, notifications, story, Polymarket, Steam, podcast, search,
// IRC), split out of renderer.js for the 40 KB size budget. Loaded right after
// renderer.js by index.html and the exporter bundles.

(function attachFeedRenderers(SimpleStoryRenderer) {
  'use strict';

SimpleStoryRenderer.prototype.renderArticleBlock = function (block) {
    const article = document.createElement('article');
    article.className = 'news-article';

    const newsPreset = SimpleStoryUtils.sanitizeEnum(
      block.newsPreset,
      ['custom', 'nytimes', 'wapo', 'atlantic', 'people', 'tmz', 'verge', 'huffpost', 'nypost', 'infowars', 'eonline', 'foxnews', 'cnn'],
      'custom'
    );

    // Apply preset class if not custom
    if (newsPreset !== 'custom') {
      article.classList.add(`news-article-${newsPreset}`);
    } else {
      // Apply font style class for custom preset
      const fontStyle = SimpleStoryUtils.sanitizeEnum(block.fontStyle, ['serif', 'sans', 'tabloid'], 'serif');
      article.classList.add(`news-article-${fontStyle}`);

      // Apply accent color as CSS variable for custom preset
      const accentColor = SimpleStoryUtils.sanitizeColor(block.accentColor, '#c00');
      article.style.setProperty('--article-accent', accentColor);
    }

    const image = block.image
      ? `<div class="article-hero"><img src="${this.getImageUrl(block.image)}" alt=""></div>`
      : '';

    // Action icons
    const shareIcon = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" ' +
      'y1="6.51" x2="8.59" y2="10.49"/></svg>';
    const saveIcon = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>';
    const commentIcon = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';

    article.innerHTML = `
      ${image}
      <div class="article-meta">
        ${block.source ? `<span class="article-source">${SimpleStoryUtils.escapeHtml(block.source)}</span>` : ''}
        ${block.timestamp ? `<span class="article-date">${SimpleStoryUtils.escapeHtml(block.timestamp)}</span>` : ''}
      </div>
      <h1 class="article-headline">${SimpleStoryUtils.escapeHtml(block.headline)}</h1>
      ${block.author ? `<p class="article-author">By ${SimpleStoryUtils.escapeHtml(block.author)}</p>` : ''}
      <div class="article-body">${this.renderInlineText(block.content)}</div>
      <div class="article-actions">
        <span class="article-action article-action-share">${shareIcon}<span>Share</span></span>
        <span class="article-action article-action-save">${saveIcon}<span>Save</span></span>
        <span class="article-action article-action-comment">${commentIcon}<span>Comment</span></span>
      </div>
    `;

    this.attachBlockActions(article, 'article', block.actions, block.actionEffects);
    return article;
};


SimpleStoryRenderer.prototype.renderEmailBlock = function (block) {
    const email = document.createElement('div');
    email.className = 'email-message';

    // Email action icons
    const replyIcon = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 17 4 12 9 7"/><path d="M20 18v-2a4 4 0 0 0-4-4H4"/></svg>';
    const forwardIcon = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 17 20 12 15 7"/><path d="M4 18v-2a4 4 0 0 1 4-4h12"/></svg>';
    const deleteIcon = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>';
    const archiveIcon = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><polyline points="21 8 21 21 3 21 3 8"/><rect x="1" y="3" width="22" height="5"/><line x1="10" y1="12" x2="14" y2="12"/></svg>';
    const starIcon = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>';

    email.innerHTML = `
      <div class="email-toolbar">
        <span class="email-action email-action-reply" title="Reply">${replyIcon}</span>
        <span class="email-action email-action-forward" title="Forward">${forwardIcon}</span>
        <span class="email-action email-action-archive" title="Archive">${archiveIcon}</span>
        <span class="email-action email-action-delete" title="Delete">${deleteIcon}</span>
        <span class="email-action email-action-star" title="Star">${starIcon}</span>
      </div>
      <div class="email-header">
        <div class="email-subject">${SimpleStoryUtils.escapeHtml(block.subject)}</div>
        <div class="email-meta">
          <span class="email-from">
            <strong class="email-from-name">${SimpleStoryUtils.escapeHtml(block.fromName || '')}</strong>
            &lt;<span class="email-from-addr">${SimpleStoryUtils.escapeHtml(block.from)}</span>&gt;
          </span>
          <span class="email-date">${SimpleStoryUtils.escapeHtml(block.timestamp || '')}</span>
        </div>
        <div class="email-to">To: <span class="email-to-val">${SimpleStoryUtils.escapeHtml(block.to)}</span></div>
      </div>
      <div class="email-body">${this.renderInlineText(block.content)}</div>
    `;

    this.attachBlockActions(email, 'email', block.actions, block.actionEffects);
    return email;
};


SimpleStoryRenderer.prototype.renderDialogueBlock = function (block) {
    const el = document.createElement('div');
    el.className = 'block block-dialogue';
    const layout = ['vn', 'chat', 'cinematic'].indexOf(block.layout) !== -1 ? block.layout : 'vn';
    const align = ['left', 'center', 'right'].indexOf(block.align) !== -1 ? block.align : 'left';
    el.setAttribute('data-layout', layout);
    el.setAttribute('data-align', align);

    const name = block.speaker
      ? `<div class="dialogue-name">${SimpleStoryUtils.escapeHtml(block.speaker)}</div>` : '';
    const portrait = block.portrait
      ? `<div class="dialogue-portrait"><img src="${SimpleStoryUtils.escapeAttr(this.getImageUrl(block.portrait))}" alt=""></div>` : '';
    const text = `<div class="dialogue-text reveal-tw-target" data-tw-text="${SimpleStoryUtils.escapeAttr(block.content || '')}">${this.renderInlineText(block.content || '')}</div>`;

    el.innerHTML = `${portrait}<div class="dialogue-body">${name}${text}</div>`;
    this.attachBlockActions(el, 'dialogue', block.actions, block.actionEffects);
    return el;
};


SimpleStoryRenderer.prototype.renderMessageBlock = function (block) {
    const wrapper = document.createElement('div');
    wrapper.className = 'chat-message-wrapper';

    // Check if using new array format or old single-message format
    const messages = block.messages || [
      {
        direction: block.direction || 'incoming',
        content: block.content || '',
        timestamp: block.timestamp || '',
        sender: block.sender || '',
        avatar: block.avatar || ''
      }
    ];

    // Render each message in the conversation with iMessage-style layout
    messages.forEach((msg, index) => {
      const message = document.createElement('div');
      const isIncoming = msg.direction !== 'outgoing';
      const direction = isIncoming ? 'incoming' : 'outgoing';

      // Determine sender - use message-level sender, fallback to block-level for incoming
      const sender = msg.sender || (isIncoming ? block.sender : '');
      const avatar = msg.avatar || (isIncoming ? block.avatar : '');

      // Check previous message to determine if we should hide sender/avatar
      const prevMsg = index > 0 ? messages[index - 1] : null;
      const prevDirection = prevMsg ? (prevMsg.direction !== 'outgoing' ? 'incoming' : 'outgoing') : null;
      const prevSender = prevMsg ? (prevMsg.sender || (prevMsg.direction !== 'outgoing' ? block.sender : '')) : null;
      const prevAvatar = prevMsg ? (prevMsg.avatar || (prevMsg.direction !== 'outgoing' ? block.avatar : '')) : null;

      const sameSenderAsPrev = prevDirection === direction && prevSender === sender && prevAvatar === avatar;

      // Check next message to determine grouping
      const nextMsg = index < messages.length - 1 ? messages[index + 1] : null;
      const nextDirection = nextMsg ? (nextMsg.direction !== 'outgoing' ? 'incoming' : 'outgoing') : null;
      const nextSender = nextMsg ? (nextMsg.sender || (nextMsg.direction !== 'outgoing' ? block.sender : '')) : null;
      const nextAvatar = nextMsg ? (nextMsg.avatar || (nextMsg.direction !== 'outgoing' ? block.avatar : '')) : null;

      const sameSenderAsNext = nextDirection === direction && nextSender === sender && nextAvatar === avatar;

      // Build class list
      let classes = `chat-message ${direction}`;
      if (sameSenderAsPrev) {
        classes += ' hide-sender hide-avatar consecutive';
      } else {
        classes += ' first-in-group';
      }
      if (!sameSenderAsNext) {
        classes += ' last-in-group';
      }
      message.className = classes;

      // Build avatar HTML - only show if avatar URL is provided
      let avatarHtml = '';
      if (avatar) {
        avatarHtml = `<img src="${this.getImageUrl(avatar)}" alt="" class="message-avatar">`;
      }

      // Build sender name HTML - show if sender is provided
      const senderHtml = sender
        ? `<div class="message-sender">${SimpleStoryUtils.escapeHtml(sender)}</div>`
        : '';

      // Build timestamp
      const timeHtml = msg.timestamp
        ? `<div class="message-time">${SimpleStoryUtils.escapeHtml(msg.timestamp)}</div>`
        : '';

      message.innerHTML = `
        ${avatarHtml}
        <div class="message-content">
          ${senderHtml}
          <div class="message-bubble">${this.renderInlineText(msg.content || '')}</div>
          ${timeHtml}
        </div>
      `;

      wrapper.appendChild(message);
    });

    // Add message input field with send button
    const inputDiv = document.createElement('div');
    inputDiv.className = 'message-input-container';
    const sendIcon = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/></svg>';
    inputDiv.innerHTML = `
      <input type="text" class="message-input" placeholder="Text Message">
      <button class="message-send-btn" title="Send">${sendIcon}</button>
    `;
    wrapper.appendChild(inputDiv);

    this.attachBlockActions(wrapper, 'message', block.actions, block.actionEffects);
    return wrapper;
};


SimpleStoryRenderer.prototype.renderNotificationBlock = function (block) {
    const notification = document.createElement('div');
    const notificationType = SimpleStoryUtils.sanitizeEnum(
      block.notificationType,
      ['info', 'success', 'warning', 'error'],
      'info'
    );
    notification.className = `notification notification-${notificationType}`;
    notification.innerHTML = `<div class="notification-content">${this.renderInlineText(block.content)}</div>`;
    this.attachBlockActions(notification, 'notification', block.actions, block.actionEffects);
    return notification;
};


SimpleStoryRenderer.prototype.renderStoryBlock = function (block) {
    const story = document.createElement('div');
    story.className = 'instagram-story';

    const avatar = block.avatar
      ? `<img src="${this.getImageUrl(block.avatar)}" alt="" class="story-avatar">`
      : `<div class="story-avatar placeholder"></div>`;

    story.innerHTML = `
      <div class="story-ring">
        ${avatar}
      </div>
      <span class="story-username">${SimpleStoryUtils.escapeHtml(block.username)}</span>
      ${block.timestamp ? `<span class="story-timestamp">${SimpleStoryUtils.escapeHtml(block.timestamp)}</span>` : ''}
    `;

    this.attachBlockActions(story, 'story', block.actions, block.actionEffects);
    return story;
};


SimpleStoryRenderer.prototype.renderLockNotificationBlock = function (block) {
    const notification = document.createElement('div');
    notification.className = 'lock-notification';

    const bubbleColor = block.bubbleColor || '#007aff';

    const iconHtml = block.appIcon
      ? `<img src="${this.getImageUrl(block.appIcon)}" alt="" class="lock-notification-icon">`
      : `<div class="lock-notification-icon placeholder" style="background: ${SimpleStoryUtils.escapeHtml(bubbleColor)}"></div>`;

    // Build action buttons HTML
    const action1Label = block.action1Label || '';
    const action2Label = block.action2Label || '';
    const hasActions = action1Label || action2Label;

    const actionsHtml = hasActions ? `
      <div class="lock-notification-actions">
        ${action1Label ? `<button class="lock-action-btn lock-action-1">${SimpleStoryUtils.escapeHtml(action1Label)}</button>` : ''}
        ${action2Label ? `<button class="lock-action-btn lock-action-2">${SimpleStoryUtils.escapeHtml(action2Label)}</button>` : ''}
        <button class="lock-action-btn lock-dismiss lock-action-dismiss">
          <svg viewBox="0 0 24 24" width="14" height="14">
            <path fill="currentColor" d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/>
          </svg>
        </button>
      </div>
    ` : '';

    notification.innerHTML = `
      <div class="lock-notification-bubble" style="background: ${SimpleStoryUtils.escapeHtml(bubbleColor)}20; border-color: ${SimpleStoryUtils.escapeHtml(bubbleColor)}40">
        <div class="lock-notification-header">
          ${iconHtml}
          <span class="lock-notification-app">${SimpleStoryUtils.escapeHtml(block.appName || 'App')}</span>
          <span class="lock-notification-time">${SimpleStoryUtils.escapeHtml(block.timestamp || 'now')}</span>
        </div>
        <div class="lock-notification-content">
          ${block.title ? `<div class="lock-notification-title">${SimpleStoryUtils.escapeHtml(block.title)}</div>` : ''}
          <div class="lock-notification-body">${this.renderInlineText(block.content || '')}</div>
        </div>
        ${actionsHtml}
      </div>
    `;

    this.attachBlockActions(notification, 'lock-notification', block.actions, block.actionEffects);
    return notification;
};


SimpleStoryRenderer.prototype.renderPolymarketBlock = function (block) {
    const container = document.createElement('div');
    container.className = 'polymarket-market';

    const question = block.question || 'Will this happen?';
    const description = block.description || '';
    const outcomes = block.outcomes || [
      { label: 'Yes', probability: 50 },
      { label: 'No', probability: 50 }
    ];
    const volume = block.volume || '';
    const endDate = block.endDate || '';
    const category = block.category || '';
    const comments = block.comments || '';

    // Generate outcome bars
    const outcomesHtml = outcomes.map((outcome, idx) => {
      const prob = Number(outcome && outcome.probability);
      const safeProb = Number.isFinite(prob) ? prob : 0;
      const isFirst = idx === 0;
      const colorClass = isFirst ? 'outcome-yes' : (idx === 1 ? 'outcome-no' : '');

      return `
        <div class="polymarket-outcome ${colorClass}" data-outcome="${idx}">
          <div class="outcome-header">
            <span class="outcome-label">${SimpleStoryUtils.escapeHtml(outcome && outcome.label)}</span>
            <span class="outcome-probability">${safeProb.toFixed(1)}%</span>
          </div>
          <div class="outcome-bar">
            <div class="outcome-bar-fill" style="width: ${safeProb}%"></div>
          </div>
        </div>
      `;
    }).join('');

    // Meta info
    const metaItems = [];
    if (volume) metaItems.push(`<span class="polymarket-volume">$${SimpleStoryUtils.escapeHtml(volume)} Vol.</span>`);
    if (comments) metaItems.push(`<span class="polymarket-comments">${SimpleStoryUtils.escapeHtml(comments)} comments</span>`);
    if (endDate) metaItems.push(`<span class="polymarket-end-date">Ends ${SimpleStoryUtils.escapeHtml(endDate)}</span>`);

    // Description HTML
    const descriptionHtml = description ? `<p class="polymarket-description">${this.renderInlineText(description)}</p>` : '';

    container.innerHTML = `
      <div class="polymarket-header">
        ${category ? `<span class="polymarket-category">${SimpleStoryUtils.escapeHtml(category)}</span>` : ''}
        <div class="polymarket-logo">
          <svg viewBox="0 0 24 24" width="20" height="20">
            <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="2"/>
            <path d="M12 6v6l4 2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
          </svg>
        </div>
      </div>
      <h3 class="polymarket-question">${SimpleStoryUtils.escapeHtml(question)}</h3>
      ${descriptionHtml}
      <div class="polymarket-outcomes">
        ${outcomesHtml}
      </div>
      ${metaItems.length > 0 ? `<div class="polymarket-meta">${metaItems.join('<span class="meta-dot">•</span>')}</div>` : ''}
    `;

    this.attachBlockActions(container, 'polymarket', block.actions, block.actionEffects);
    return container;
};


SimpleStoryRenderer.prototype.renderSteamPatchNotesBlock = function (block) {
    const container = document.createElement('div');
    container.className = 'steam-patch-notes';

    const gameName = block.gameName || 'Game';
    const version = block.version || '';
    const date = block.date || '';
    const gameIcon = block.gameIcon ? this.resolveAssetUrl(block.gameIcon) : '';
    const gameBanner = block.gameBanner ? this.resolveAssetUrl(block.gameBanner) : '';
    const sections = block.sections || [];

    // Build sections HTML
    const sectionsHtml = sections.map(section => {
      const itemsHtml = (section.items || []).map(item =>
        `<li class="steam-change-item">${this.renderInlineText(item)}</li>`
      ).join('');

      return `
        <div class="steam-section">
          <h4 class="steam-section-title">${SimpleStoryUtils.escapeHtml(section.title || 'Changes')}</h4>
          <ul class="steam-change-list">
            ${itemsHtml}
          </ul>
        </div>
      `;
    }).join('');

    // Game icon HTML
    const iconHtml = gameIcon
      ? `<img src="${this.getImageUrl(gameIcon)}" alt="" class="steam-game-icon">`
      : `<div class="steam-game-icon placeholder">
          <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor">
            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>
          </svg>
        </div>`;

    // Banner HTML (optional)
    const bannerHtml = gameBanner
      ? `<div class="steam-banner"><img src="${this.getImageUrl(gameBanner)}" alt=""></div>`
      : '';

    // Action icons
    const likeIcon = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"/></svg>';
    const dislikeIcon = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3zm7-13h2.67A2.31 2.31 0 0 1 22 4v7a2.31 2.31 0 0 1-2.33 2H17"/></svg>';
    const shareIcon = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" ' +
      'y1="6.51" x2="8.59" y2="10.49"/></svg>';
    const commentIcon = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
    const awardIcon = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="6"/><path d="M15.477 12.89L17 22l-5-3-5 3 1.523-9.11"/></svg>';

    container.innerHTML = `
      ${bannerHtml}
      <div class="steam-header">
        ${iconHtml}
        <div class="steam-header-info">
          <h3 class="steam-game-name">${SimpleStoryUtils.escapeHtml(gameName)}</h3>
          <div class="steam-meta">
            ${version ? `<span class="steam-version">${SimpleStoryUtils.escapeHtml(version)}</span>` : ''}
            ${date ? `<span class="steam-date">${SimpleStoryUtils.escapeHtml(date)}</span>` : ''}
          </div>
        </div>
      </div>
      <div class="steam-content">
        <div class="steam-update-label">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
            <path d="M17 3H7c-1.1 0-2 .9-2 2v16l7-3 7 3V5c0-1.1-.9-2-2-2z"/>
          </svg>
          <span>Patch Notes</span>
        </div>
        ${sectionsHtml}
      </div>
      <div class="steam-actions-bar">
        <span class="steam-action steam-action-like">${likeIcon} ${SimpleStoryUtils.escapeHtml(String(block.likes || ''))}</span>
        <span class="steam-action steam-action-dislike">${dislikeIcon} ${SimpleStoryUtils.escapeHtml(String(block.dislikes || ''))}</span>
        <span class="steam-action steam-action-share">${shareIcon}</span>
        <span class="steam-action steam-action-comment">${commentIcon}</span>
        <span class="steam-action steam-award steam-action-award">${awardIcon}</span>
      </div>
    `;

    this.attachBlockActions(container, 'steam-patch-notes', block.actions, block.actionEffects);
    return container;
};


SimpleStoryRenderer.prototype.renderPodcastBlock = function (block) {
    const container = document.createElement('div');
    container.className = 'podcast-block';

    const podcastName = block.podcastName || 'Podcast Name';
    const publisher = block.publisher || 'Publisher';
    const coverArt = block.coverArt ? this.resolveAssetUrl(block.coverArt) : '';
    const rating = block.rating || '';
    const ratingCount = block.ratingCount || '';
    const category = block.category || '';
    const frequency = block.frequency || '';
    const description = block.description || '';
    const episodes = block.episodes || [];
    const selectedSeason = block.selectedSeason || '';

    // Cover art HTML
    const coverHtml = coverArt
      ? `<img src="${this.getImageUrl(coverArt)}" alt="" class="podcast-cover">`
      : `<div class="podcast-cover placeholder"></div>`;

    // Rating stars
    let ratingStarsHtml = '';
    if (rating) {
      const ratingNum = parseFloat(rating);
      const fullStars = Math.floor(ratingNum);
      const hasHalfStar = ratingNum % 1 >= 0.5;
      const emptyStars = 5 - fullStars - (hasHalfStar ? 1 : 0);

      const starFull = '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/></svg>';
      const starHalf = '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21 12 17.27 18.18 21l-1.64-7.03L22 9.24zM12 15.4V6.1l1.71 4.04 4.38.38-3.32 2.88 1 4.28L12 15.4z"/></svg>';
      const starEmpty = '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21 12 17.27 18.18 21l-1.64-7.03L22 9.24zM12 15.4l-3.76 2.27 1-4.28-3.32-2.88 4.38-.38L12 6.1l1.71 4.04 4.38.38-3.32 2.88 1' +
        ' 4.28L12 15.4z"/></svg>';

      ratingStarsHtml = starFull.repeat(fullStars) + (hasHalfStar ? starHalf : '') + starEmpty.repeat(emptyStars);
    }

    // Meta info (category, frequency)
    const metaParts = [];
    if (category) metaParts.push(SimpleStoryUtils.escapeHtml(category));
    if (frequency) metaParts.push(SimpleStoryUtils.escapeHtml(frequency));
    const metaHtml = metaParts.length > 0 ? `<span class="podcast-meta-info">${metaParts.join(' · ')}</span>` : '';

    // Episodes HTML
    const playIcon = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';

    const episodesHtml = episodes.map((episode, idx) =>
      SimpleStoryUtils.podcastEpisodeRow(episode, idx, `<button class="podcast-episode-play-btn" title="Play episode">${playIcon}</button>`)
    ).join('');

    // Action icons
    const followIcon = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>';
    const shareIcon = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" ' +
      'y1="6.51" x2="8.59" y2="10.49"/></svg>';
    const trailerIcon = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';

    container.innerHTML = `
      <div class="podcast-header">
        ${coverHtml}
        <div class="podcast-info">
          <h2 class="podcast-name">${SimpleStoryUtils.escapeHtml(podcastName)}</h2>
          <div class="podcast-publisher">${SimpleStoryUtils.escapeHtml(publisher)}</div>
          ${rating ? `
            <div class="podcast-rating">
              <span class="podcast-stars">${ratingStarsHtml}</span>
              <span class="podcast-rating-value">${SimpleStoryUtils.escapeHtml(rating)}</span>
              ${ratingCount ? `<span class="podcast-rating-count">(${SimpleStoryUtils.escapeHtml(ratingCount)})</span>` : ''}
            </div>
          ` : ''}
          ${metaHtml}
        </div>
      </div>
      <div class="podcast-description">
        <p class="podcast-desc-text">${this.renderInlineText(description || '')}</p>
        ${description ? `<button class="podcast-more-btn">MORE</button>` : ''}
      </div>
      <div class="podcast-actions">
        <button class="podcast-trailer-btn">${trailerIcon}<span>Trailer</span></button>
        <button class="podcast-follow-btn podcast-action-primary">${followIcon}<span>Follow</span></button>
        <button class="podcast-share-btn" aria-label="Share">${shareIcon}</button>
      </div>
      ${selectedSeason ? `
        <div class="podcast-season-selector">
          <span class="podcast-season-label">${SimpleStoryUtils.escapeHtml(selectedSeason)}</span>
          <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M7 10l5 5 5-5z"/></svg>
        </div>
      ` : ''}
      <div class="podcast-episodes">
        ${episodesHtml}
      </div>
    `;

    this.attachBlockActions(container, 'podcast', block.actions, block.actionEffects);
    return container;
};


SimpleStoryRenderer.prototype.renderSearchResultsBlock = function (block) {
    const container = document.createElement('div');
    container.className = 'search-results-block';

    const query = block.query || 'search query';
    const activeTab = block.activeTab || 'all';
    const resultsCount = block.resultsCount || '';
    const resultsTime = block.resultsTime || '';
    const didYouMean = block.didYouMean || '';
    const results = block.results || [];

    // Tab navigation
    const tabs = ['all', 'images', 'news', 'videos', 'maps', 'more'];
    const tabLabels = { all: 'All', images: 'Images', news: 'News', videos: 'Videos', maps: 'Maps', more: 'More' };
    const tabIcons = {
      all: '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><circle cx="10.5" cy="10.5" r="7"/><path d="M21 21l-5.2-5.2"/></svg>',
      images: '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>',
      news: '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zM9 17H7v-7h2v7zm4 0h-2V7h2v10zm4 0h-2v-4h2v4z"/></svg>',
      videos: '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z"/></svg>',
      maps: '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M20.5 3l-.16.03L15 5.1 9 3 3.36 4.9c-.21.07-.36.25-.36.48V20.5c0 .28.22.5.5.5l.16-.03L9 18.9l6 2.1 5.64-1.9c.21-.07.36-.25.36-.48V3.5c0-.28-.22-.5-.5-.5zM15 19l-6-2.11V5l6 2.11V19z"/></svg>',
      more: '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/><circle cx="5" cy="12" r="2"/></svg>'
    };

    const tabsHtml = tabs.map(tab => {
      const isActive = tab === activeTab;
      return `<div class="search-tab ${isActive ? 'active' : ''}" data-tab="${tab}">
        ${tabIcons[tab] || ''}
        <span>${tabLabels[tab]}</span>
      </div>`;
    }).join('');

    // Did you mean suggestion
    const didYouMeanHtml = didYouMean
      ? `<div class="search-did-you-mean">Did you mean: <a href="#">${SimpleStoryUtils.escapeHtml(didYouMean)}</a></div>`
      : '';

    // Results meta
    const resultsMetaHtml = (resultsCount || resultsTime)
      ? `<div class="search-results-meta">${resultsCount ? SimpleStoryUtils.escapeHtml(resultsCount) : ''} ${resultsTime ? SimpleStoryUtils.escapeHtml(resultsTime) : ''}</div>`
      : '';

    // Search results
    const resultsHtml = results.map((result, idx) => {
      const breadcrumb = result.breadcrumb || result.url || '';
      const title = result.title || 'Result';
      const description = result.description || '';

      return `
        <div class="search-result" data-result-index="${idx}">
          <div class="search-result-breadcrumb">${SimpleStoryUtils.escapeHtml(breadcrumb)}</div>
          <h3 class="search-result-title">${SimpleStoryUtils.escapeHtml(title)}</h3>
          ${description ? `<p class="search-result-description">${this.renderInlineText(description)}</p>` : ''}
        </div>
      `;
    }).join('');

    // Search icon
    const searchIcon = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>';
    const micIcon = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm-1-9c0-.55.45-1 1-1s1 .45 1 1v6c0 .55-.45 1-1 1s-1-.45-1-1V5z"/><path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24' +
      '-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z"/></svg>';

    container.innerHTML = `
      <div class="search-header">
        <div class="search-logo">
          <span style="font-weight: 500; color: #5f6368;">Search</span>
        </div>
        <div class="search-input-container">
          <div class="search-input-wrapper">
            ${searchIcon}
            <input type="text" class="search-input" value="${SimpleStoryUtils.escapeHtml(query)}" aria-label="Search query" readonly>
            <div class="search-input-icons">
              ${micIcon}
            </div>
          </div>
        </div>
      </div>
      <div class="search-tabs">
        ${tabsHtml}
      </div>
      <div class="search-content">
        ${resultsMetaHtml}
        ${didYouMeanHtml}
        <div class="search-results">
          ${resultsHtml}
        </div>
      </div>
    `;

    this.attachBlockActions(container, 'search-results', block.actions, block.actionEffects);
    return container;
};


SimpleStoryRenderer.prototype.renderIrcChatBlock = function (block) {
    const container = document.createElement('div');
    container.className = 'irc-chat';

    const channel = block.channel || 'general';
    const topic = block.topic || '';
    const messages = block.messages || [];

    // Apply custom styling
    if (block.font) {
      const fontMap = {
        'monospace': "'Courier New', Consolas, monospace",
        'sans-serif': "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
        'serif': "Georgia, 'Times New Roman', serif"
      };
      container.style.fontFamily = fontMap[block.font] || fontMap['monospace'];
    }
    if (block.textColor) {
      const textColor = SimpleStoryUtils.sanitizeColor(block.textColor);
      if (textColor) {
        container.style.setProperty('--irc-text', textColor);
        container.style.setProperty('--irc-text-muted', textColor);
      }
    }
    if (block.backgroundColor) {
      const backgroundColor = SimpleStoryUtils.sanitizeColor(block.backgroundColor);
      if (backgroundColor) container.style.setProperty('--irc-bg', backgroundColor);
    }

    let messagesHtml = '';
    messages.forEach(msg => {
      const msgType = msg.type || 'user';
      const content = msg.content || '';

      if (msgType === 'system') {
        // System message - wrapped in <> with no nickname
        messagesHtml += `
          <div class="irc-message irc-system-message">
            <span class="irc-timestamp">${SimpleStoryUtils.escapeHtml(msg.timestamp || '')}</span>
            <span class="irc-system-content">&lt;${this.renderInlineText(content)}&gt;</span>
          </div>
        `;
      } else {
        // Regular user message
        const nickname = msg.nickname || 'user';
        // Generate a consistent color from nickname
        const hash = nickname.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
        const hue = hash % 360;

        messagesHtml += `
          <div class="irc-message">
            <span class="irc-timestamp">${SimpleStoryUtils.escapeHtml(msg.timestamp || '')}</span>
            <span class="irc-nickname" style="color: hsl(${hue}, 70%, 45%)">&lt;${SimpleStoryUtils.escapeHtml(nickname)}&gt;</span>
            <span class="irc-content">${this.renderInlineText(content)}</span>
          </div>
        `;
      }
    });

    // Send button icon
    const sendIcon = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/></svg>';

    container.innerHTML = `
      <div class="irc-header">
        <span class="irc-channel">#${SimpleStoryUtils.escapeHtml(channel)}</span>
        ${topic ? `<span class="irc-topic">${SimpleStoryUtils.escapeHtml(topic)}</span>` : ''}
      </div>
      <div class="irc-messages">
        ${messagesHtml}
      </div>
      <div class="irc-input-container">
        <span class="irc-input-prompt">&gt;</span>
        <input type="text" class="irc-input-field" placeholder="Type a message..." aria-label="IRC message input">
        <button class="irc-send-btn" title="Send">${sendIcon}</button>
      </div>
    `;

    this.attachBlockActions(container, 'irc-chat', block.actions, block.actionEffects);
    return container;
};


})(typeof module !== 'undefined' && module.exports
  ? require('./renderer.js')
  : SimpleStoryRenderer);
