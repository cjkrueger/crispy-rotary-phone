// Media block renderers for SimpleStoryRenderer (card, ambient, sidebar ad,
// video, embed), split out of renderer.js for the 40 KB size budget. Loaded
// right after renderer.js by index.html and the exporter bundles.

(function attachMediaRenderers(SimpleStoryRenderer) {
  'use strict';

SimpleStoryRenderer.prototype.renderCardBlock = function (block) {
    const card = document.createElement('div');
    card.className = 'content-card';

    const image = block.image
      ? `<div class="card-image"><img src="${this.getImageUrl(block.image)}" alt=""></div>`
      : '';

    card.innerHTML = `
      ${image}
      <div class="card-body">
        ${block.title ? `<h3 class="card-title">${SimpleStoryUtils.escapeHtml(block.title)}</h3>` : ''}
        ${block.subtitle ? `<p class="card-subtitle">${SimpleStoryUtils.escapeHtml(block.subtitle)}</p>` : ''}
        ${block.content ? `<div class="card-content">${this.renderInlineText(block.content)}</div>` : ''}
      </div>
    `;

    this.attachBlockActions(card, 'card', block.actions, block.actionEffects);
    return card;
};


SimpleStoryRenderer.prototype.renderAmbientBlock = function (block) {
    // Ambient audio is handled at the player level (SimpleStoryApp) so it
    // persists across pages, obeys browser autoplay policy (starts on first
    // user gesture), and exposes a mute toggle. Render nothing here to avoid a
    // second, inline <audio autoplay> element. The studio preview won't play
    // ambient audio — that's acceptable/out of scope.
    return document.createDocumentFragment();
};


SimpleStoryRenderer.prototype.renderSidebarAdBlock = function (block) {
    const ad = document.createElement('div');
    const adStyle = SimpleStoryUtils.sanitizeEnum(block.adStyle, ['banner', 'square', 'skyscraper'], 'banner');
    ad.className = `sidebar-ad sidebar-ad-${adStyle}`;

    const sponsorHtml = block.sponsorName || block.sponsorLogo
      ? `<div class="ad-sponsor">
          ${block.sponsorLogo ? `<img src="${this.getImageUrl(block.sponsorLogo)}" alt="" class="ad-sponsor-logo">` : ''}
          <span class="ad-sponsor-name">${SimpleStoryUtils.escapeHtml(block.sponsorName || 'Sponsored')}</span>
        </div>`
      : '<div class="ad-sponsor"><span class="ad-sponsor-name">Sponsored</span></div>';

    const imageHtml = block.image
      ? `<div class="ad-image"><img src="${this.getImageUrl(block.image)}" alt=""></div>`
      : '';

    const buttonHtml = block.buttonText
      ? `<button class="ad-button page-button" data-target="${SimpleStoryUtils.escapeHtml(block.buttonTarget || '')}">${SimpleStoryUtils.escapeHtml(block.buttonText)}</button>`
      : '';

    ad.innerHTML = `
      ${sponsorHtml}
      ${imageHtml}
      <div class="ad-content">
        ${block.headline ? `<div class="ad-headline">${SimpleStoryUtils.escapeHtml(block.headline)}</div>` : ''}
        ${block.description ? `<div class="ad-description">${this.renderInlineText(block.description)}</div>` : ''}
        ${buttonHtml}
      </div>
      <div class="ad-label">Ad</div>
    `;

    this.attachBlockActions(ad, 'sidebar-ad', block.actions, block.actionEffects);
    return ad;
};


SimpleStoryRenderer.prototype.renderVideoBlock = function (block) {
    const source = block.source || 'youtube';

    if (source === 'twitch') {
      return this.renderTwitchVideo(block);
    }
    return this.renderYoutubeVideo(block);
};


SimpleStoryRenderer.prototype.renderYoutubeVideo = function (block) {
    const container = document.createElement('div');
    container.className = 'video-block youtube-video';

    const videoId = block.videoId || '';
    const title = block.title || 'Video';
    const channelName = block.channelName || 'Channel';
    const views = block.views || '';
    const uploadDate = block.uploadDate || '';

    // Create thumbnail or embed
    const explicitThumbnail = SimpleStoryUtils.sanitizeCssUrl(this.resolveAssetUrl(block.thumbnail));
    const thumbnailUrl = explicitThumbnail ||
      `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg`;

    // Action icons
    const likeIcon = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"/></svg>';
    const dislikeIcon = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3zm7-13h2.67A2.31 2.31 0 0 1 22 4v7a2.31 2.31 0 0 1-2.33 2H17"/></svg>';
    const subscribeIcon = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>';
    const commentIcon = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';

    container.innerHTML = `
      <div class="youtube-player">
        <div class="youtube-thumbnail video-thumbnail" style="background-image: url('${SimpleStoryUtils.escapeHtml(thumbnailUrl)}')">
          <div class="youtube-play-button">
            <svg viewBox="0 0 68 48" width="68" height="68">
              <path class="youtube-play-bg" d="M66.52,7.74c-0.78-2.93-2.49-5.41-5.42-6.19C55.79,.13,34,0,34,0S12.21,.13,6.9,1.55 C3.97,2.33,2.27,4.81,1.48,7.74C0.06,13.05,0,24,0,24s0.06,10.95,1.48,16.26c0.78,2.93,2.49,5.41,5.42,6.19 C12.21,47.87,34,48,34,48s21.79-0.13,27.1-1.55c2` +
                `.93-0.78,4.64-3.26,5.42-6.19C67.94,34.95,68,24,68,24S67.94,13.05,66.52,7.74z" fill="#f00"/>
              <path d="M 45,24 27,14 27,34" fill="#fff"/>
            </svg>
          </div>
        </div>
      </div>
      <div class="youtube-info">
        <div class="youtube-title">${SimpleStoryUtils.escapeHtml(title)}</div>
        <div class="youtube-meta">
          <span class="youtube-channel">${SimpleStoryUtils.escapeHtml(channelName)}</span>
          <span class="youtube-stats">
            ${views ? `${SimpleStoryUtils.escapeHtml(views)} views` : ''}
            ${views && uploadDate ? ' • ' : ''}
            ${uploadDate ? SimpleStoryUtils.escapeHtml(uploadDate) : ''}
          </span>
        </div>
        <div class="youtube-actions">
          <div class="yt-actions-left">
            <span class="yt-action-btn yt-action-like">${likeIcon} ${SimpleStoryUtils.escapeHtml(String(block.likes || ''))}</span>
            <span class="yt-action-btn yt-action-dislike">${dislikeIcon} ${SimpleStoryUtils.escapeHtml(String(block.dislikes || ''))}</span>
            <span class="yt-action-btn yt-action-comment">${commentIcon}</span>
          </div>
          <span class="yt-subscribe-btn yt-action-subscribe">${subscribeIcon} Subscribe</span>
        </div>
      </div>
    `;

    // maxresdefault.jpg does not exist for every video; probe the generated
    // URL and fall back to hqdefault.jpg, then to the neutral tile.
    if (!explicitThumbnail) {
      this.probeYoutubeThumbnail(container, thumbnailUrl);
    }

    this.attachBlockActions(container, 'video', block.actions, block.actionEffects);
    return container;
};


SimpleStoryRenderer.prototype.probeYoutubeThumbnail = function (container, thumbnailUrl) {
    if (typeof Image === 'undefined') return;
    const thumb = container.querySelector('.youtube-thumbnail');
    if (!thumb) return;

    const probe = (url, onError) => {
      const img = new Image();
      img.onerror = onError;
      img.src = url;
    };

    probe(thumbnailUrl, () => {
      const fallbackUrl = SimpleStoryUtils.sanitizeCssUrl(
        thumbnailUrl.replace(/maxresdefault\.jpg$/, 'hqdefault.jpg')
      );
      if (!fallbackUrl) return;
      thumb.style.backgroundImage = `url('${fallbackUrl}')`;
      probe(fallbackUrl, () => {
        thumb.style.backgroundImage = '';
      });
    });
};


SimpleStoryRenderer.prototype.renderTwitchVideo = function (block) {
    const container = document.createElement('div');
    container.className = 'video-block twitch-stream';

    const streamerName = block.streamerName || block.channelName || 'Streamer';
    const title = block.title || 'Live Stream';
    const game = block.game || '';
    const viewers = block.viewers || '';
    const isLive = block.isLive !== false;
    const thumbnailUrl = SimpleStoryUtils.sanitizeCssUrl(this.resolveAssetUrl(block.thumbnail));

    // Twitch purple color: #9146ff
    const liveIndicator = isLive
      ? '<span class="twitch-live-badge">LIVE</span>'
      : '<span class="twitch-offline-badge">OFFLINE</span>';

    const viewerCount = viewers
      ? `<span class="twitch-viewers"><svg viewBox="0 0 20 20" width="16" height="16"><path fill="currentColor" d="M10 2a8 8 0 100 16 8 8 0 000-16zm0 14a6 6 0 110-12 6 6 0 010 12z"/><circle fill="currentColor" cx="10" cy="10" r="3"/></svg> ${SimpleStoryUtils.escapeHtml(viewers)}</span>`
      : '';

    // Twitch action icons
    const heartIcon = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>';
    const starIcon = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/></svg>';
    const giftIcon = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M20 6h-2.18c.11-.31.18-.65.18-1a2.996 2.996 0 0 0-5.5-1.65l-.5.67-.5-.68A3.01 3.01 0 0 0 9 2C7.34 2 6 3.34 6 5c0 .35.07.69.18 1H4c-1.11 0-1.99.89-1.99 2L2 19c0 1.11.89 2 2 2h16c1.11' +
      ' 0 2-.89 2-2V8c0-1.11-.89-2-2-2zm-5-2c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zM9 4c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zm11 15H4v-2h16v2zm0-5H4V8h5.08L7 10.83 8.62 12 11 8.76l1-1.36 1 1.36L15.38 12 17 10.83 14.92 8H20v6z"/></svg>';
    const chatIcon = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z"/></svg>';
    const clipIcon = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';

    container.innerHTML = `
      <div class="twitch-player">
        <div class="twitch-thumbnail video-thumbnail" ${thumbnailUrl ? `style="background-image: url('${SimpleStoryUtils.escapeHtml(thumbnailUrl)}')"` : ''}>
          ${liveIndicator}
          <div class="twitch-play-overlay">
            <svg class="twitch-logo" viewBox="0 0 256 268" width="48" height="48">
              <path fill="#9146ff" d="M17.458 0L0 46.556v186.201h63.983v34.934h34.931l34.898-34.934h52.36L256 162.954V0H17.458zm23.259 23.263h192.025v128.029l-40.739 40.741H128L93.099 226.93v-34.897H40.717V23.263zm64.008 116.405H128V69.844h-23.275v69.824zm63.997 0h23.27V69.844h-23.27v69.824z"/>
            </svg>
          </div>
          ${viewerCount}
        </div>
      </div>
      <div class="twitch-info">
        <div class="twitch-title">${SimpleStoryUtils.escapeHtml(title)}</div>
        <div class="twitch-meta">
          <span class="twitch-streamer">${SimpleStoryUtils.escapeHtml(streamerName)}</span>
          ${game ? `<span class="twitch-game">${SimpleStoryUtils.escapeHtml(game)}</span>` : ''}
        </div>
      </div>
      <div class="twitch-actions">
        <button class="twitch-action twitch-action-follow" title="Follow">${heartIcon}<span>Follow</span></button>
        <button class="twitch-action twitch-action-subscribe twitch-action-primary" title="Subscribe">${starIcon}<span>Subscribe</span></button>
        <button class="twitch-action twitch-action-gift" title="Gift a Sub">${giftIcon}</button>
        <button class="twitch-action twitch-action-chat" title="Chat">${chatIcon}</button>
        <button class="twitch-action twitch-action-clip" title="Clip">${clipIcon}</button>
      </div>
    `;

    this.attachBlockActions(container, 'video', block.actions, block.actionEffects);
    return container;
};


SimpleStoryRenderer.prototype.renderEmbedBlock = function (block) {
    const container = document.createElement('div');
    container.className = 'embed-block';

    const code = block.code || '';
    const showPreview = block.showPreview !== false;
    const sandboxPermissions = SimpleStoryUtils.sanitizeSandbox(block.sandboxPermissions);

    if (showPreview && code) {
      // Create sandboxed iframe for safety
      const iframe = document.createElement('iframe');
      iframe.className = 'embed-iframe';
      iframe.sandbox = sandboxPermissions;
      iframe.setAttribute('frameborder', '0');
      iframe.setAttribute('scrolling', 'auto');

      // Create the HTML document content for the iframe
      const iframeContent = `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <style>
            * { box-sizing: border-box; }
            body {
              margin: 0;
              padding: 0;
              font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
              background: transparent;
            }
          </style>
        </head>
        <body>${code}</body>
        </html>
      `;

      // Use srcdoc for inline HTML content
      iframe.srcdoc = iframeContent;

      container.appendChild(iframe);
    } else {
      // Show code preview when preview is disabled
      const codePreview = document.createElement('div');
      codePreview.className = 'embed-code-preview';
      codePreview.innerHTML = `
        <div class="embed-code-header">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
            <polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>
          </svg>
          <span>HTML Code</span>
        </div>
        <pre class="embed-code-content">${SimpleStoryUtils.escapeHtml(code)}</pre>
      `;
      container.appendChild(codePreview);
    }

    this.attachBlockActions(container, 'embed', block.actions, block.actionEffects);
    return container;
};


})(typeof module !== 'undefined' && module.exports
  ? require('./renderer.js')
  : SimpleStoryRenderer);
