/**
 * SimpleStory Block Actions
 * The one action table: maps each interactive block type's action names to the
 * CSS selectors the player binds them to, plus the name patterns (polymarket's
 * bet<N>). Consumed by the renderer, the agent's block-types tool and the docs
 * test, so the three cannot drift apart.
 */

const SimpleStoryBlockActions = {
  // Action selectors map action names to CSS selectors for each block type
  selectors: {
    // Social post (Twitter/X)
    'social-post': {
      like: '.stat.likes',
      repost: '.stat.reposts',
      reply: '.stat.replies',
      view: '.stat.views',
      bookmark: '.stat.bookmark',
      share: '.stat.share',
      rate: '.community-note-rate-btn',
      'post-reply': '.social-reply-btn'
    },
    // Instagram post
    'post': {
      like: '.post-likes',
      comment: '.post-comments'
    },
    // LinkedIn profile post
    'profile': {
      like: '.linkedin-action:nth-child(1)',
      comment: '.linkedin-action:nth-child(2)',
      repost: '.linkedin-action:nth-child(3)',
      send: '.linkedin-action:nth-child(4)'
    },
    // Reddit forum post
    'forum-post': {
      upvote: '.vote-btn.upvote',
      downvote: '.vote-btn.downvote',
      comment: '.forum-action-comment',
      share: '.forum-action-share',
      save: '.forum-action-save'
    },
    // Facebook post
    'facebook-post': {
      like: '.fb-action-btn:nth-child(1)',
      comment: '.fb-action-btn:nth-child(2)',
      share: '.fb-action-btn:nth-child(3)'
    },
    // Facebook event
    'facebook-event': {
      interested: '.fb-event-action-interested',
      going: '.fb-event-action-going',
      share: '.fb-event-action-share',
      invite: '.fb-event-action-invite'
    },
    // Nextdoor post
    'nextdoor-post': {
      heart: '.nextdoor-action:nth-child(1)',
      comment: '.nextdoor-action:nth-child(2)'
    },
    // YouTube video
    'youtube-video': {
      play: '.youtube-thumbnail',
      like: '.yt-action-like',
      dislike: '.yt-action-dislike',
      subscribe: '.yt-action-subscribe',
      comment: '.yt-action-comment'
    },
    // Video block (YouTube/Twitch)
    'video': {
      play: '.video-thumbnail, .twitch-thumbnail',
      // YouTube actions
      like: '.yt-action-like',
      dislike: '.yt-action-dislike',
      subscribe: '.yt-action-subscribe',
      comment: '.yt-action-comment',
      // Twitch actions
      follow: '.twitch-action-follow',
      twitchSubscribe: '.twitch-action-subscribe',
      gift: '.twitch-action-gift',
      chat: '.twitch-action-chat',
      clip: '.twitch-action-clip'
    },
    // Polymarket prediction
    'polymarket': {
      click: '.polymarket-market',
      bet: '.polymarket-outcome'
    },
    // Steam patch notes
    'steam-patch-notes': {
      like: '.steam-action-like',
      dislike: '.steam-action-dislike',
      share: '.steam-action-share',
      comment: '.steam-action-comment',
      award: '.steam-action-award'
    },
    // News article
    'article': {
      share: '.article-action-share',
      save: '.article-action-save',
      comment: '.article-action-comment'
    },
    // News article (alias)
    'news-article': {
      share: '.article-action-share',
      save: '.article-action-save',
      comment: '.article-action-comment'
    },
    // Email
    'email': {
      reply: '.email-action-reply',
      forward: '.email-action-forward',
      delete: '.email-action-delete',
      archive: '.email-action-archive',
      star: '.email-action-star'
    },
    // Text message
    'message': {
      send: '.message-send-btn'
    },
    // IRC chat
    'irc-chat': {
      send: '.irc-send-btn'
    },
    // Card
    'card': {
      save: '.card-action-save',
      share: '.card-action-share',
      dismiss: '.card-action-dismiss'
    },
    // Notification banner
    'notification': {
      action1: '.notification-action-1',
      action2: '.notification-action-2',
      dismiss: '.notification-action-dismiss'
    },
    // Lock screen notification
    'lock-notification': {
      action1: '.lock-action-1',
      action2: '.lock-action-2',
      dismiss: '.lock-action-dismiss'
    },
    // Craigslist listing
    'craigslist-listing': {
      reply: '.cl-action-reply',
      save: '.cl-action-save',
      share: '.cl-action-share'
    },
    // Facebook Marketplace listing
    'marketplace-listing': {
      message: '.mp-action-message',
      save: '.mp-action-save',
      share: '.mp-action-share',
      offer: '.mp-action-offer'
    },
    // Podcast (Apple Podcasts style)
    'podcast': {
      play: '.podcast-episode-play-btn',
      follow: '.podcast-follow-btn',
      share: '.podcast-share-btn',
      trailer: '.podcast-trailer-btn'
    },
    // Search Results
    'search-results': {
      result0: '.search-result[data-result-index="0"]',
      result1: '.search-result[data-result-index="1"]',
      result2: '.search-result[data-result-index="2"]',
      result3: '.search-result[data-result-index="3"]',
      result4: '.search-result[data-result-index="4"]',
      didYouMean: '.search-did-you-mean a'
    }
  },

  // Numbered-action name patterns: `bet0`, `bet1`, ... each target one
  // element. `<N>` in the name is the captured digits; `<N>` in the selector
  // is where they are substituted.
  patterns: {
    polymarket: [
      { name: 'bet<N>', selector: '.polymarket-outcome[data-outcome="<N>"]' }
    ]
  }
};

// Make available globally
(typeof window !== 'undefined' ? window : globalThis).SimpleStoryBlockActions = SimpleStoryBlockActions;

// Export for module usage (tests / Node)
if (typeof module !== 'undefined' && module.exports) {
  module.exports = SimpleStoryBlockActions;
}
