// Social feed block renderers for SimpleStoryRenderer (posts, profiles, Facebook,
// forums, Nextdoor), split out of renderer.js for the 40 KB size budget. Loaded
// right after renderer.js by index.html and the exporter bundles.

(function attachSocialRenderers(SimpleStoryRenderer) {
  'use strict';

SimpleStoryRenderer.prototype.renderSocialPostBlock = function (block) {
    const hasThread = block.threadReplies && block.threadReplies.length > 0;
    const showReplyInput = block.showReplyInput;

    // Render main post
    const mainPost = this.renderSingleSocialPost(block, true);

    // If no thread/reply input, just return the single post
    if (!hasThread && !showReplyInput) {
      this.attachBlockActions(mainPost, 'social-post', block.actions, block.actionEffects);
      return mainPost;
    }

    // Create thread container
    const container = document.createElement('div');
    container.className = 'social-thread';
    container.appendChild(mainPost);

    // Render reply input if enabled
    if (showReplyInput) {
      const replyInput = document.createElement('div');
      replyInput.className = 'social-reply-input';
      const avatar = block.avatar
        ? `<img src="${this.getImageUrl(block.avatar)}" alt="" class="social-reply-avatar">`
        : `<div class="social-reply-avatar placeholder"></div>`;
      replyInput.innerHTML = `
        ${avatar}
        <div class="social-reply-input-text">Post your reply</div>
        <button class="social-reply-btn">Reply</button>
      `;
      container.appendChild(replyInput);
    }

    // Render thread replies
    if (hasThread) {
      block.threadReplies.forEach((reply) => {
        const replyPost = this.renderSingleSocialPost({
          ...reply,
          isThreadReply: true
        }, false);
        replyPost.classList.add('thread-reply');
        container.appendChild(replyPost);
      });
    }

    this.attachBlockActions(container, 'social-post', block.actions, block.actionEffects);
    return container;
};

  /**
   * Render a single social post (used for main post and thread replies)
   */

SimpleStoryRenderer.prototype.renderSingleSocialPost = function (data, isMainPost = false) {
    const post = document.createElement('div');
    post.className = 'social-post';
    if (data.isThreadReply) {
      post.classList.add('thread-reply-post');
    }

    const avatar = data.avatar
      ? `<img src="${this.getImageUrl(data.avatar)}" alt="" class="social-avatar">`
      : `<div class="social-avatar placeholder"></div>`;

    const verified = data.verified
      ? '<svg class="verified-badge" viewBox="0 0 24 24" width="16" height="16"><path fill="currentColor" d="M22.25 12c0-1.43-.88-2.67-2.19-3.34.46-1.39.2-2.9-.81-3.91s-2.52-1.27-3.91-.81c-.66-1.31-1.91-2.19-3.34-2.19s-2.67.88-3.34 2.19c-1.39-.46-2.9-.2-3.91.81s-1.27 2.52-.81 3.9' +
        '1C2.63 9.33 1.75 10.57 1.75 12s.88 2.67 2.19 3.34c-.46 1.39-.2 2.9.81 3.91s2.52 1.27 3.91.81c.66 1.31 1.91 2.19 3.34 2.19s2.67-.88 3.34-2.19c1.39.46 2.9.2 3.91-.81s1.27-2.52.81-3.91c1.31-.67 2.19-1.91 2.19-3.34zm-11.07 4.86-3.64-3.64 1.41-1.41 2.23 2.23 4.75-4.75 1.41 1.' +
        '41-6.16 6.16z"/></svg>'
      : '';

    // Action icons
    const replyIcon = '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M1.751 10.004c-.056-.815.051-1.63.218-2.421.316-1.505.937-2.933 1.873-4.124C5.016 1.985 6.6 1 9.002 1h6c3.5 0 5.5 1.5 6.5 3.5s1 4.5 1 6.5c0 2.5-.5 5-2 7s-4 3-6.5 3h-1l-4 4v-4c-3 0-5.5-1.5-6.751-4.496-.46' +
      '5-.994-.693-2.1-.692-3.226v-.278c0-.825.076-1.592.192-2.496z"/></svg>';
    const repostIcon = '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M4.5 3.88l4.432 4.14-1.364 1.46L5.5 7.55V16c0 1.1.896 2 2 2H13v2H7.5c-2.209 0-4-1.79-4-4V7.55L1.432 9.48.068 8.02 4.5 3.88zM16.5 6H11V4h5.5c2.209 0 4 1.79 4 4v8.45l2.068-1.93 1.364 1.46-4.432 4.14-4.432' +
      '-4.14 1.364-1.46 2.068 1.93V8c0-1.1-.896-2-2-2z"/></svg>';
    const likeIcon = '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M16.697 5.5c-1.222-.06-2.679.51-3.89 2.16l-.805 1.09-.806-1.09C9.984 6.01 8.526 5.44 7.304 5.5c-1.243.07-2.349.78-2.91 1.91-.552 1.12-.633 2.78.479 4.82 1.074 1.97 3.257 4.27 7.129 6.61 3.87-2.34 6.052-4.' +
      '64 7.126-6.61 1.111-2.04 1.03-3.7.477-4.82-.561-1.13-1.666-1.84-2.908-1.91zm4.187 7.69c-1.351 2.48-4.001 5.12-8.379 7.67l-.503.3-.504-.3c-4.379-2.55-7.029-5.19-8.382-7.67-1.36-2.5-1.41-4.86-.514-6.67.887-1.79 2.647-2.91 4.601-3.01 1.651-.09 3.368.56 4.798 2.01 1.429-1.45 3' +
      '.146-2.1 4.796-2.01 1.954.1 3.714 1.22 4.601 3.01.896 1.81.846 4.17-.514 6.67z"/></svg>';
    const viewIcon = '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M8.75 21V3h2v18h-2zM18 21V8.5h2V21h-2zM4 21l.004-10h2L6 21H4zm9.248 0v-7h2v7h-2z"/></svg>';
    const bookmarkIcon = '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M4 4.5C4 3.12 5.119 2 6.5 2h11C18.881 2 20 3.12 20 4.5v18.44l-8-5.71-8 5.71V4.5zM6.5 4c-.276 0-.5.22-.5.5v14.56l6-4.29 6 4.29V4.5c0-.28-.224-.5-.5-.5h-11z"/></svg>';
    const shareIcon = '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 2.59l5.7 5.7-1.41 1.42L13 6.41V16h-2V6.41l-3.3 3.3-1.41-1.42L12 2.59zM21 15l-.02 3.51c0 1.38-1.12 2.49-2.5 2.49H5.5C4.11 21 3 19.88 3 18.5V15h2v3.5c0 .28.22.5.5.5h12.98c.28 0 .5-.22.5-.5L19 15h2z"/></svg>';

    // Community note (optional)
    const communityNoteIcon = '<svg viewBox="0 0 24 24" width="20" height="20"><path fill="currentColor" d="M7.471 21H.472l.029-1.027c.184-6.618 3.736-8.977 7-8.977.963 0 1.95.212 2.87.672-1.608 1.732-2.762 4.389-2.869 8.248L7.471 21zM7.5 7.5c0-1.657 1.343-3 3-3s3 1.343 3 3-1.343' +
      ' 3-3 3-3-1.343-3-3zm6.334 5.5c.92-.46 1.907-.672 2.87-.672 3.265 0 6.817 2.359 7.001 8.977L23.528 21h-7c-.063-2.843-.673-5.078-1.749-6.79-.455-.724-.988-1.355-1.584-1.881-.103-.092-.21-.181-.322-.266.202-.168.392-.349.568-.543.88-.967 1.528-2.166 1.749-3.52H19.5c1.103 0 2-' +
      '.897 2-2s-.897-2-2-2h-3.5V3h-4v4h1.76c-.148.478-.365.926-.634 1.332-.746 1.126-1.856 1.918-3.126 2.168.329.25.629.535.895.847.45-.155.918-.259 1.401-.306l-.003-.002c.299-.024.603-.039.913-.039.963 0 1.95.212 2.87.672-.09.087-.178.176-.263.266-.596.526-1.129 1.157-1.584 1.8' +
      '81-.214.341-.41.701-.588 1.078-.064-.063-.131-.124-.199-.183.014-.016.027-.032.041-.049-.468.335-.98.718-1.525 1.178-.157.133-.32.274-.49.425.219-.075.441-.143.667-.203zM4.5 7.5c0-1.657 1.343-3 3-3s3 1.343 3 3-1.343 3-3 3-3-1.343-3-3z"/></svg>';
    const communityNote = data.communityNote && data.communityNoteText
      ? `<div class="social-community-note">
          <div class="community-note-header">
            ${communityNoteIcon}
            <span>Readers added context</span>
          </div>
          <div class="community-note-content">${this.renderInlineText(data.communityNoteText)}</div>
          <div class="community-note-footer">
            <span class="community-note-footer-text">Do you find this helpful?</span>
            <button class="community-note-rate-btn">Rate it</button>
          </div>
        </div>`
      : '';

    // Timestamp with dot separator
    const timestamp = data.timestamp ? `<span class="social-timestamp"> · ${SimpleStoryUtils.escapeHtml(data.timestamp)}</span>` : '';

    // Image grid (Twitter/X style)
    const imageGrid = this.renderSocialPostImageGrid(data.images, data.imageAlts);

    post.innerHTML = `
      <div class="social-post-header">
        ${avatar}
        <div class="social-author">
          <div class="social-name-line">
            <span class="social-display-name">${SimpleStoryUtils.escapeHtml(data.displayName || '')}</span>
            ${verified}
            <span class="social-handle">@${SimpleStoryUtils.escapeHtml(data.username || '')}</span>
            ${timestamp}
          </div>
        </div>
        <button class="social-more-btn">···</button>
      </div>
      <div class="social-post-content">${this.renderInlineText(data.content || '')}</div>
      ${imageGrid}
      ${communityNote}
      <div class="social-post-stats">
        <span class="stat replies">${replyIcon}${data.replies ? SimpleStoryUtils.escapeHtml(data.replies) : ''}</span>
        <span class="stat reposts">${repostIcon}${data.reposts ? SimpleStoryUtils.escapeHtml(data.reposts) : ''}</span>
        <span class="stat likes">${likeIcon}${data.likes ? SimpleStoryUtils.escapeHtml(data.likes) : ''}</span>
        <span class="stat views">${viewIcon}${data.views ? SimpleStoryUtils.escapeHtml(data.views) : ''}</span>
        <span class="stat bookmark">${bookmarkIcon}</span>
        <span class="stat share">${shareIcon}</span>
      </div>
    `;

    return post;
};

  /**
   * Render Twitter/X style image grid (1-4 images)
   */

SimpleStoryRenderer.prototype.renderSocialPostImageGrid = function (images, imageAlts) {
    if (!images || images.length === 0) {
      return '';
    }

    // Pair each image with its alt text (same order as images), then drop
    // empty image URLs.
    const alts = Array.isArray(imageAlts) ? imageAlts : [];
    const validPairs = images
      .map((img, i) => ({ img, alt: alts[i] || '' }))
      .filter(pair => pair.img && pair.img.trim() !== '');
    if (validPairs.length === 0) {
      return '';
    }

    const count = Math.min(validPairs.length, 4); // Max 4 images
    const gridClass = `social-image-grid social-image-grid-${count}`;

    const imageItems = validPairs.slice(0, 4).map((pair) => {
      return `<div class="social-image-item"><img src="${this.getImageUrl(pair.img)}" alt="${SimpleStoryUtils.escapeHtml(pair.alt)}" loading="lazy"></div>`;
    }).join('');

    return `<div class="${gridClass}">${imageItems}</div>`;
};


SimpleStoryRenderer.prototype.renderPostBlock = function (block) {
    const post = document.createElement('div');
    post.className = 'instagram-post';

    const avatar = block.avatar
      ? `<img src="${this.getImageUrl(block.avatar)}" alt="" class="post-avatar">`
      : `<div class="post-avatar placeholder"></div>`;

    const image = block.image
      ? `<div class="post-image"><img src="${this.getImageUrl(block.image)}" alt="${SimpleStoryUtils.escapeHtml(block.imageAlt || '')}"></div>`
      : '';

    post.innerHTML = `
      <div class="post-header">
        ${avatar}
        <span class="post-username">${SimpleStoryUtils.escapeHtml(block.username)}</span>
        ${block.timestamp ? `<span class="post-timestamp">${SimpleStoryUtils.escapeHtml(block.timestamp)}</span>` : ''}
      </div>
      ${image}
      ${block.likes ? `<div class="post-likes">${SimpleStoryUtils.escapeHtml(block.likes)} likes</div>` : ''}
      <div class="post-caption">
        <span class="caption-username">${SimpleStoryUtils.escapeHtml(block.username)}</span>
        <span class="post-caption-text">${this.renderInlineText(block.content)}</span>
      </div>
      ${block.comments ? `<div class="post-comments">View all ${SimpleStoryUtils.escapeHtml(block.comments)} comments</div>` : ''}
    `;

    this.attachBlockActions(post, 'post', block.actions, block.actionEffects);
    return post;
};


SimpleStoryRenderer.prototype.renderProfileBlock = function (block) {
    const profile = document.createElement('div');
    profile.className = 'linkedin-post';

    const avatar = block.avatar
      ? `<img src="${this.getImageUrl(block.avatar)}" alt="" class="linkedin-avatar">`
      : `<div class="linkedin-avatar placeholder"></div>`;

    // LinkedIn reaction icons
    const likeIcon = '<svg viewBox="0 0 24 24" width="16" height="16"><circle cx="12" cy="12" r="10" fill="#0a66c2"/><path fill="#fff" d="M8 14.8l-1.5-1.5c-.4-.4-.4-1 0-1.4l4-4c.4-.4 1-.4 1.4 0l4 4c.4.4.4 1 0 1.4L14.4 14.8" transform="rotate(180 12 12)"/></svg>';
    const celebrateIcon = '<svg viewBox="0 0 24 24" width="16" height="16"><circle cx="12" cy="12" r="10" fill="#6dae4f"/><path fill="#fff" d="M7 13l2 2 6-6" stroke="#fff" stroke-width="2" fill="none"/></svg>';
    const loveIcon = '<svg viewBox="0 0 24 24" width="16" height="16"><circle cx="12" cy="12" r="10" fill="#df704d"/><path fill="#fff" d="M12 7.5c-1-1.5-3-2-4.5-.5s-1.5 3-.5 4.5l5 5 5-5c1-1.5.5-3-.5-4.5s-3.5-1-4.5.5z"/></svg>';

    // Action icons
    const likeActionIcon = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M7 22V11M2 13v6a2 2 0 002 2h10.27a2 2 0 001.98-1.67l1.23-7A2 2 0 0015.5 10H12V5a3 3 0 00-3-3l-1 1-4 8H2z"/></svg>';
    const commentIcon = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></svg>';
    const repostIcon = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M17 1l4 4-4 4"/><path d="M3 11V9a4 4 0 014-4h14"/><path d="M7 23l-4-4 4-4"/><path d="M21 13v2a4 4 0 01-4 4H3"/></svg>';
    const sendIcon = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M22 2L11 13"/><path d="M22 2L15 22l-4-9-9-4z"/></svg>';

    profile.innerHTML = `
      <div class="linkedin-header">
        ${avatar}
        <div class="linkedin-author">
          <span class="linkedin-name">${SimpleStoryUtils.escapeHtml(block.name)}</span>
          ${block.headline ? `<span class="linkedin-headline">${SimpleStoryUtils.escapeHtml(block.headline)}</span>` : ''}
          <span class="linkedin-timestamp"><span class="linkedin-timestamp-val">${block.timestamp ? SimpleStoryUtils.escapeHtml(block.timestamp) : ''}</span> • <svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor"><path d="M8 0a8 8 0 108 8 8 8 0 00-8-8zm0 14.5a6.5 6` +
            `.5 0 110-13 6.5 6.5 0 010 13z"/><circle cx="8" cy="8" r="4"/></svg></span>
        </div>
      </div>
      ${block.content ? `<div class="linkedin-content">${this.renderInlineText(block.content)}</div>` : ''}
      <div class="linkedin-reactions">
        <div class="linkedin-reaction-icons">
          ${likeIcon}${celebrateIcon}${loveIcon}
          <span class="linkedin-reaction-count">${SimpleStoryUtils.escapeHtml(String(block.reactions || ''))}</span>
        </div>
        <div class="linkedin-engagement">
          ${block.comments && String(block.comments).trim() ? `<span>${SimpleStoryUtils.escapeHtml(String(block.comments).trim())} comments</span>` : ''}
          ${block.reposts && String(block.reposts).trim() ? `<span>${SimpleStoryUtils.escapeHtml(String(block.reposts).trim())} reposts</span>` : ''}
        </div>
      </div>
      <div class="linkedin-actions">
        <button class="linkedin-action">${likeActionIcon}<span>Like</span></button>
        <button class="linkedin-action">${commentIcon}<span>Comment</span></button>
        <button class="linkedin-action">${repostIcon}<span>Repost</span></button>
        <button class="linkedin-action">${sendIcon}<span>Send</span></button>
      </div>
    `;

    this.attachBlockActions(profile, 'profile', block.actions, block.actionEffects);
    return profile;
};


SimpleStoryRenderer.prototype.renderForumPostBlock = function (block) {
    const post = document.createElement('div');
    post.className = 'forum-post';

    // Render comments if any
    const commentsList = block.commentsList || [];
    let commentsHtml = '';
    if (commentsList.length > 0) {
      commentsHtml = `
        <div class="forum-comments">
          ${commentsList.map(comment => `
            <div class="forum-comment">
              <div class="forum-comment-sidebar">
                <div class="forum-comment-line"></div>
              </div>
              <div class="forum-comment-main">
                <div class="forum-comment-meta">
                  <span class="forum-comment-author">u/${SimpleStoryUtils.escapeHtml(comment.username || 'user')}</span>
                  ${comment.upvotes ? `<span class="forum-comment-score">${SimpleStoryUtils.escapeHtml(comment.upvotes)} points</span>` : ''}
                </div>
                <div class="forum-comment-body">${this.renderInlineText(comment.content || '')}</div>
                <div class="forum-comment-actions">
                  <span class="forum-action-small">Reply</span>
                  <span class="forum-action-small">Share</span>
                  <span class="forum-action-small">Save</span>
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      `;
    }

    const commentCount = block.commentCount || block.comments || commentsList.length || '0';

    post.innerHTML = `
      <div class="forum-post-sidebar">
        <button class="vote-btn upvote" aria-label="Upvote">
          <svg viewBox="0 0 24 24" width="20" height="20">
            <path fill="currentColor" d="M12 4l-8 8h5v8h6v-8h5z"/>
          </svg>
        </button>
        <span class="vote-count">${SimpleStoryUtils.escapeHtml(block.upvotes || '0')}</span>
        <button class="vote-btn downvote" aria-label="Downvote">
          <svg viewBox="0 0 24 24" width="20" height="20">
            <path fill="currentColor" d="M12 20l8-8h-5V4H9v8H4z"/>
          </svg>
        </button>
      </div>
      <div class="forum-post-main">
        <div class="forum-post-meta">
          <span class="forum-subreddit">r/<span class="forum-subreddit-val">${SimpleStoryUtils.escapeHtml(block.subreddit || 'community')}</span></span>
          <span class="forum-dot">•</span>
          <span class="forum-author">Posted by u/<span class="forum-author-val">${SimpleStoryUtils.escapeHtml(block.username || 'user')}</span></span>
          ${block.timestamp ? `<span class="forum-timestamp">${SimpleStoryUtils.escapeHtml(block.timestamp)}</span>` : ''}
        </div>
        <h3 class="forum-post-title">${SimpleStoryUtils.escapeHtml(block.title || '')}</h3>
        ${block.content ? `<div class="forum-post-body">${this.renderInlineText(block.content)}</div>` : ''}
        <div class="forum-post-actions">
          <span class="forum-action">
            <svg viewBox="0 0 24 24" width="16" height="16">
              <path fill="currentColor" d="M21 6h-2V3H5v3H3v15h18V6zm-4 0H7V5h10v1z"/>
            </svg>
            ${SimpleStoryUtils.escapeHtml(commentCount)} Comments
          </span>
          <span class="forum-action">
            <svg viewBox="0 0 24 24" width="16" height="16">
              <path fill="currentColor" d="M18 16v2H6v-2l-4 4 4 4v-2h12v2l4-4-4-4zm0-12v2H6V4L2 8l4 4V10h12v2l4-4-4-4z"/>
            </svg>
            Share
          </span>
          <span class="forum-action">
            <svg viewBox="0 0 24 24" width="16" height="16">
              <path fill="currentColor" d="M17 3H7a2 2 0 0 0-2 2v16l7-3 7 3V5a2 2 0 0 0-2-2z"/>
            </svg>
            Save
          </span>
        </div>
        ${commentsHtml}
      </div>
    `;

    this.attachBlockActions(post, 'forum-post', block.actions, block.actionEffects);
    return post;
};


SimpleStoryRenderer.prototype.renderFacebookPostBlock = function (block) {
    const post = document.createElement('div');
    post.className = 'facebook-post';

    const avatar = block.avatar
      ? `<img src="${this.getImageUrl(block.avatar)}" alt="" class="fb-avatar">`
      : `<div class="fb-avatar placeholder"></div>`;

    const privacyIcon = {
      'public': '<svg viewBox="0 0 24 24" width="12" height="12"><path fill="currentColor" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v' +
        '-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z"/></svg>',
      'friends': '<svg viewBox="0 0 24 24" width="12" height="12"><path fill="currentColor" d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.' +
        '33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/></svg>',
      'private': '<svg viewBox="0 0 24 24" width="12" height="12"><path fill="currentColor" d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.3' +
        '9-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z"/></svg>'
    };

    const image = block.image
      ? `<div class="fb-post-image"><img src="${this.getImageUrl(block.image)}" alt=""></div>`
      : '';

    post.innerHTML = `
      <div class="fb-post-header">
        ${avatar}
        <div class="fb-post-author">
          <span class="fb-display-name">${SimpleStoryUtils.escapeHtml(block.displayName || 'User')}</span>
          <span class="fb-post-meta">
            <span class="fb-timestamp">${block.timestamp ? SimpleStoryUtils.escapeHtml(block.timestamp) : ''}</span>
            ${block.timestamp ? ' · ' : ''}
            ${privacyIcon[block.privacy] || privacyIcon['public']}
          </span>
        </div>
      </div>
      ${block.content ? `<div class="fb-post-content">${this.renderInlineText(block.content)}</div>` : ''}
      ${image}
      <div class="fb-post-stats">
        ${block.likes ? `<span class="fb-stat">👍 ${SimpleStoryUtils.escapeHtml(block.likes)}</span>` /* chatty-ok: Facebook like glyph inside rendered story content, not studio chrome */ : ''}
        <span class="fb-stat-right">
          ${block.comments ? `${SimpleStoryUtils.escapeHtml(block.comments)} comments` : ''}
          ${block.comments && block.shares ? ' · ' : ''}
          ${block.shares ? `${SimpleStoryUtils.escapeHtml(block.shares)} shares` : ''}
        </span>
      </div>
      <div class="fb-post-actions">
        <button class="fb-action-btn">
          <svg viewBox="0 0 24 24" width="18" height="18">
            <path fill="currentColor" d="M1 21h4V9H1v12zm22-11c0-1.1-.9-2-2-2h-6.31l.95-4.57.03-.32c0-.41-.17-.79-.44-1.06L14.17 1 7.59 7.59C7.22 7.95 7 8.45 7 9v10c0 1.1.9 2 2 2h9c.83 0 1.54-.5 1.84-1.22l3.02-7.05c.09-.23.14-.47.14-.73v-2z"/>
          </svg>
          Like
        </button>
        <button class="fb-action-btn">
          <svg viewBox="0 0 24 24" width="18" height="18">
            <path fill="currentColor" d="M21.99 4c0-1.1-.89-2-1.99-2H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h14l4 4-.01-18z"/>
          </svg>
          Comment
        </button>
        <button class="fb-action-btn">
          <svg viewBox="0 0 24 24" width="18" height="18">
            <path fill="currentColor" d="M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11c.54.5 1.25.81 2.04.81 1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3c0 .24.04.47.09.7L8.04 9.81C7.5 9.31 6.79 9 6 9c-1.66 0-3 1.34-3 3s1.34 3 3 3c.79 0 1.5-` +
              `.31 2.04-.81l7.12 4.16c-.05.21-.08.43-.08.65 0 1.61 1.31 2.92 2.92 2.92 1.61 0 2.92-1.31 2.92-2.92s-1.31-2.92-2.92-2.92z"/>
          </svg>
          Share
        </button>
      </div>
    `;

    this.attachBlockActions(post, 'facebook-post', block.actions, block.actionEffects);
    return post;
};


SimpleStoryRenderer.prototype.renderFacebookEventBlock = function (block) {
    const container = document.createElement('div');
    container.className = 'facebook-event';

    const coverImage = block.coverImage
      ? `<div class="fb-event-cover"><img src="${this.getImageUrl(block.coverImage)}" alt=""></div>`
      : `<div class="fb-event-cover placeholder"></div>`;

    const hostAvatar = block.hostAvatar
      ? `<img src="${this.getImageUrl(block.hostAvatar)}" alt="" class="fb-event-host-avatar">`
      : `<div class="fb-event-host-avatar placeholder"></div>`;

    const locationIcon = block.isOnline
      ? '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M15 8c0-1.42-.5-2.73-1.33-3.76.42-.14.86-.24 1.33-.24 2.21 0 4 1.79 4 4s-1.79 4-4 4c-.43 0-.84-.09-1.23-.21-.03-.01-.06-.02-.1-.03A5.98 5.98 0 0 0 15 8zm1.66 5.13C18.03 14.06 19 15.32 19 17v3h4v' +
        '-3c0-2.18-3.58-3.47-6.34-3.87zM9 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2m0 9c-2.7 0-5.8 1.29-6 2.01V18h12v-1c-.2-.71-3.3-2-6-2M9 4c2.21 0 4 1.79 4 4s-1.79 4-4 4-4-1.79-4-4 1.79-4 4-4zm0 9c2.67 0 8 1.34 8 4v3H1v-3c0-2.66 5.33-4 8-4z"/></svg>'
      : '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>';

    // Icons for actions
    const starIcon = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/></svg>';
    const checkIcon = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>';
    const shareIcon = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11c.54.5 1.25.81 2.04.81 1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3c0 .24.04.47.09.7L8.04 9.81C7' +
      '.5 9.31 6.79 9 6 9c-1.66 0-3 1.34-3 3s1.34 3 3 3c.79 0 1.5-.31 2.04-.81l7.12 4.16c-.05.21-.08.43-.08.65 0 1.61 1.31 2.92 2.92 2.92 1.61 0 2.92-1.31 2.92-2.92s-1.31-2.92-2.92-2.92z"/></svg>';
    const inviteIcon = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M15 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm-9-2V7H4v3H1v2h3v3h2v-3h3v-2H6zm9 4c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg>';

    container.innerHTML = `
      ${coverImage}
      <div class="fb-event-content">
        <div class="fb-event-date">${SimpleStoryUtils.escapeHtml(block.dateTime || 'Date & Time')}</div>
        <h2 class="fb-event-name">${SimpleStoryUtils.escapeHtml(block.eventName || 'Event Name')}</h2>
        <div class="fb-event-location">
          ${locationIcon}
          <span>${SimpleStoryUtils.escapeHtml(block.isOnline ? 'Online Event' : (block.location || 'Location'))}</span>
        </div>
        <div class="fb-event-stats">
          ${block.interestedCount ? `<span class="fb-event-stat">${starIcon} ${SimpleStoryUtils.escapeHtml(block.interestedCount)} interested</span>` : ''}
          ${block.goingCount ? `<span class="fb-event-stat">${checkIcon} ${SimpleStoryUtils.escapeHtml(block.goingCount)} going</span>` : ''}
        </div>
        ${block.hostName ? `
          <div class="fb-event-host">
            ${hostAvatar}
            <span>Hosted by <strong>${SimpleStoryUtils.escapeHtml(block.hostName)}</strong></span>
          </div>
        ` : ''}
        ${block.description ? `<div class="fb-event-description">${this.renderInlineText(block.description)}</div>` : ''}
        <div class="fb-event-actions">
          <button class="fb-event-action fb-event-action-interested">${starIcon}<span>Interested</span></button>
          <button class="fb-event-action fb-event-action-going fb-event-action-primary">${checkIcon}<span>Going</span></button>
          <button class="fb-event-action fb-event-action-share" aria-label="Share">${shareIcon}</button>
          <button class="fb-event-action fb-event-action-invite" aria-label="Invite">${inviteIcon}</button>
        </div>
      </div>
    `;

    this.attachBlockActions(container, 'facebook-event', block.actions, block.actionEffects);
    return container;
};


SimpleStoryRenderer.prototype.renderNextdoorPostBlock = function (block) {
    const container = document.createElement('div');
    container.className = 'nextdoor-post';

    const avatar = block.avatar
      ? `<img src="${this.getImageUrl(block.avatar)}" alt="" class="nextdoor-avatar">`
      : `<div class="nextdoor-avatar placeholder"></div>`;

    // Nextdoor icons
    const heartIcon = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z"/></svg>';
    const commentIcon = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></svg>';

    container.innerHTML = `
      <div class="nextdoor-header">
        ${avatar}
        <div class="nextdoor-author">
          <span class="nextdoor-name">${SimpleStoryUtils.escapeHtml(block.username || 'Neighbor')}</span>
          <span class="nextdoor-meta">
            ${block.neighborhood ? `<span class="nextdoor-neighborhood">${SimpleStoryUtils.escapeHtml(block.neighborhood)}</span>` : ''}
            ${block.timestamp ? `<span class="nextdoor-timestamp">· ${SimpleStoryUtils.escapeHtml(block.timestamp)}</span>` : ''}
          </span>
        </div>
      </div>
      <div class="nextdoor-content">${this.renderInlineText(block.content || '')}</div>
      <div class="nextdoor-actions">
        <button class="nextdoor-action">${heartIcon}<span>${SimpleStoryUtils.escapeHtml(String(block.reactions || '0'))}</span></button>
        <button class="nextdoor-action">${commentIcon}<span>${SimpleStoryUtils.escapeHtml(String(block.comments || '0'))}</span></button>
      </div>
    `;

    this.attachBlockActions(container, 'nextdoor-post', block.actions, block.actionEffects);
    return container;
};


})(typeof module !== 'undefined' && module.exports
  ? require('./renderer.js')
  : SimpleStoryRenderer);
