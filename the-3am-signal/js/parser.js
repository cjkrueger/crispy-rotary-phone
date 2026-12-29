/**
 * SimpleStory Page Parser
 * Parses the custom page format into structured data
 */

class SimpleStoryParser {
  // Maximum source length to prevent DoS (1MB)
  static MAX_SOURCE_LENGTH = 1024 * 1024;

  /**
   * Parse a complete page file
   * @param {string} source - The page source to parse
   * @returns {Object} Parsed page object
   * @throws {Error} If source is invalid
   */
  static parse(source) {
    // Validate input
    if (typeof source !== 'string') {
      throw new Error('Parser source must be a string');
    }

    if (source.length > this.MAX_SOURCE_LENGTH) {
      throw new Error(`Source exceeds maximum length of ${this.MAX_SOURCE_LENGTH} characters`);
    }

    const { frontmatter, body } = this.extractFrontmatter(source);
    const blocks = this.parseBody(body);

    return {
      id: frontmatter.id,
      template: frontmatter.template || 'generic',
      title: frontmatter.title,
      frontmatter,
      blocks
    };
  }

  /**
   * Extract YAML frontmatter from source
   */
  static extractFrontmatter(source) {
    const frontmatterRegex = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/;
    const match = source.match(frontmatterRegex);

    if (!match) {
      return { frontmatter: {}, body: source };
    }

    const frontmatter = this.parseYaml(match[1]);
    const body = match[2];

    return { frontmatter, body };
  }

  /**
   * Simple YAML parser for frontmatter.
   * Supported:
   * - key: value pairs (string, number, boolean)
   * - quoted strings, including colons inside them (key: "A: B")
   * - inline arrays: key: [a, b, "c, d"]
   * - block arrays: a key followed by indented "- item" lines
   * - one level of nested objects (indented key: value lines)
   * Not supported (a warning naming the field is logged, and the field skipped):
   * - multi-line block scalars (key: | or key: >)
   * - deep (>1 level) nesting
   */
  static parseYaml(yaml) {
    const result = {};
    const lines = yaml.split('\n');
    let currentKey = null;      // top-level key currently accepting children
    let currentIndent = 0;
    let container = null;       // object or array being filled under currentKey

    for (const line of lines) {
      if (line.trim() === '' || line.trim().startsWith('#')) continue;

      const indent = line.search(/\S/);
      const content = line.trim();

      // Block array item: "- value" indented under a key with an empty value
      if (content === '-' || content.startsWith('- ')) {
        const itemRaw = content === '-' ? '' : content.slice(2).trim();
        if (currentKey !== null && indent > currentIndent) {
          if (!Array.isArray(container)) {
            container = [];
            result[currentKey] = container;
          }
          container.push(this.parseValue(itemRaw));
        }
        continue;
      }

      // Unsupported multi-line block scalars (key: | / key: >)
      const blockScalar = content.match(/^([a-zA-Z_][a-zA-Z0-9_]*):\s*[|>][+-]?\s*$/);
      if (blockScalar) {
        console.warn(`[SimpleStory] Frontmatter field "${blockScalar[1]}" uses an unsupported multi-line block scalar (| or >) and was skipped.`);
        currentKey = null;
        container = null;
        continue;
      }

      // Check for key: value pair with quoted string support
      // Matches: key: "value with: colon" or key: 'value' or key: value
      const quotedMatch = content.match(/^([a-zA-Z_][a-zA-Z0-9_]*):\s*["'](.*)["']\s*$/);
      const keyValueMatch = quotedMatch || content.match(/^([a-zA-Z_][a-zA-Z0-9_]*):\s*(.*)$/);

      if (keyValueMatch) {
        const [, key, value] = keyValueMatch;

        if (indent === 0) {
          // Top-level key
          if (value === '') {
            // Start of a nested object or block array (resolved by its children)
            currentKey = key;
            currentIndent = indent;
            container = {};
            result[key] = container;
          } else {
            result[key] = this.parseValue(value);
            currentKey = null;
            container = null;
          }
        } else if (container && !Array.isArray(container) && indent > currentIndent) {
          // Nested key-value
          container[key] = this.parseValue(value);
        }
      }
    }

    return result;
  }

  /**
   * Parse a YAML scalar value (or inline array)
   */
  static parseValue(value) {
    // Boolean
    if (value === 'true') return true;
    if (value === 'false') return false;

    // Number
    if (/^-?\d+$/.test(value)) return parseInt(value, 10);
    if (/^-?\d+\.\d+$/.test(value)) return parseFloat(value);

    // Inline array: [a, b, "c, d"]
    if (value.startsWith('[') && value.endsWith(']')) {
      return this.parseInlineArray(value.slice(1, -1));
    }

    // Quoted string
    if ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))) {
      return value.slice(1, -1);
    }

    // Plain string
    return value;
  }

  /**
   * Split the inside of an inline array on commas, respecting quotes, and
   * parse each item. Returns an array of parsed values.
   */
  static parseInlineArray(inner) {
    if (inner.trim() === '') return [];
    const items = [];
    let buf = '';
    let quote = null;
    let escaped = false;
    for (const ch of inner) {
      if (escaped) {
        buf += ch;
        escaped = false;
      } else if (quote && ch === '\\') {
        escaped = true;
      } else if (quote) {
        if (ch === quote) quote = null;
        else buf += ch;
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === ',') {
        items.push(buf.trim());
        buf = '';
      } else {
        buf += ch;
      }
    }
    items.push(buf.trim());
    return items.map(item => this.parseValue(item));
  }

  /**
   * Parse action string into action mappings
   * Format: "like->page-id, upvote->other-page?set=var:value"
   */
  static parseActions(actionString) {
    if (!actionString) return null;

    const actions = {};
    const pairs = actionString.split(',').map(s => s.trim());

    for (const pair of pairs) {
      const arrowIndex = pair.indexOf('->');
      if (arrowIndex === -1) continue;

      const element = pair.slice(0, arrowIndex).trim();
      const target = pair.slice(arrowIndex + 2).trim();

      if (element && target) {
        actions[element] = target;
      }
    }

    return Object.keys(actions).length > 0 ? actions : null;
  }

  // Maximum number of blocks per page
  static MAX_BLOCKS = 500;

  /**
   * Parse the body content into blocks
   */
  static parseBody(body) {
    if (!body || typeof body !== 'string') {
      return [];
    }

    const blocks = [];
    const lines = body.split('\n');
    let i = 0;

    while (i < lines.length && blocks.length < this.MAX_BLOCKS) {
      const line = lines[i];

      // Skip empty lines at the start
      if (line.trim() === '') {
        i++;
        continue;
      }

      // Fenced block (:::type)
      if (line.trim().startsWith(':::')) {
        const { block, endIndex } = this.parseFencedBlock(lines, i);
        if (block) {
          blocks.push(block);
          i = endIndex + 1;
          continue;
        }
        // Malformed or unterminated fence — skip the opener line so we always
        // make progress. Without this, the paragraph collector below stops on
        // ':::' lines, so i never advances and the parser loops forever.
        i++;
        continue;
      }

      // Heading
      if (line.trim().startsWith('#')) {
        const match = line.match(/^(#{1,6})\s+(.*)$/);
        if (match) {
          blocks.push({
            type: 'heading',
            level: match[1].length,
            content: match[2]
          });
          i++;
          continue;
        }
      }

      // Horizontal rule
      if (/^---+$/.test(line.trim()) || /^\*\*\*+$/.test(line.trim())) {
        blocks.push({ type: 'hr' });
        i++;
        continue;
      }

      // Image (standalone)
      if (line.trim().startsWith('![')) {
        const match = line.trim().match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
        if (match) {
          blocks.push({
            type: 'image',
            alt: match[1],
            src: match[2]
          });
          i++;
          continue;
        }
      }

      // Paragraph (collect consecutive non-empty lines)
      const paragraphLines = [];
      while (i < lines.length && lines[i].trim() !== '' &&
             !lines[i].trim().startsWith(':::') &&
             !lines[i].trim().startsWith('#') &&
             !/^---+$/.test(lines[i].trim())) {
        paragraphLines.push(lines[i]);
        i++;
      }

      if (paragraphLines.length > 0) {
        const content = paragraphLines.join('\n');

        // Check if it's just a button or link
        const buttonMatch = content.trim().match(/^\[!([^\]]+)\]\(([^()]*(?:\([^()]*\)[^()]*)*)\)$/);
        if (buttonMatch) {
          blocks.push({
            type: 'button',
            text: buttonMatch[1],
            target: buttonMatch[2]
          });
          continue;
        }

        const linkOnlyMatch = content.trim().match(/^\[([^\]]+)\]\(([^()]*(?:\([^()]*\)[^()]*)*)\)$/);
        if (linkOnlyMatch && !content.includes('\n')) {
          blocks.push({
            type: 'link',
            text: linkOnlyMatch[1],
            target: linkOnlyMatch[2]
          });
          continue;
        }

        blocks.push({
          type: 'paragraph',
          content: content
        });
      }
    }

    return blocks;
  }

  /**
   * Parse a fenced block (:::type ... :::)
   */
  static parseFencedBlock(lines, startIndex) {
    const openLine = lines[startIndex].trim();
    const typeMatch = openLine.match(/^:::(\S+)(?:\s+(.*))?$/);

    if (!typeMatch) {
      return { block: null, endIndex: startIndex };
    }

    const blockType = typeMatch[1];
    const blockModifier = typeMatch[2] || null;

    // Find closing :::
    let endIndex = startIndex + 1;
    const contentLines = [];
    let foundClose = false;

    while (endIndex < lines.length) {
      if (lines[endIndex].trim() === ':::') {
        foundClose = true;
        break;
      }
      contentLines.push(lines[endIndex]);
      endIndex++;
    }

    if (!foundClose) {
      // No closing tag, treat as regular content
      return { block: null, endIndex: startIndex };
    }

    // Parse the block content based on type
    const block = this.parseBlockContent(blockType, blockModifier, contentLines);
    return { block, endIndex };
  }

  /**
   * Parse content within a fenced block
   */
  static parseBlockContent(type, modifier, lines) {
    const content = lines.join('\n');

    // Split on --- to separate header from body
    // Handle both cases: --- at start of content or after a newline
    const parts = content.split(/^---\n|\n---\n/);
    const headerPart = parts[0];
    const bodyPart = parts.slice(1).join('\n---\n');

    // Parse header as key-value pairs
    const props = {};
    const headerLines = headerPart.split('\n');
    let headerText = [];

    for (const line of headerLines) {
      const kvMatch = line.match(/^([a-zA-Z_][a-zA-Z0-9_]*):\s*(.*)$/);
      if (kvMatch) {
        props[kvMatch[1]] = this.parseValue(kvMatch[2]);
      } else if (line.trim()) {
        headerText.push(line);
      }
    }

    // Handle specific block types
    switch (type) {
      case 'social-post':
      case 'tweet': // Legacy alias
        return this.parseSocialPostBlock(props, headerText, bodyPart);
      case 'post':
        return this.parsePostBlock(props, headerText, bodyPart);
      case 'profile':
        return this.parseProfileBlock(props, headerText, bodyPart);
      case 'article':
        return this.parseArticleBlock(props, headerText, bodyPart);
      case 'email':
        return this.parseEmailBlock(props, headerText, bodyPart);
      case 'message':
        return this.parseMessageBlock(props, headerText, bodyPart, modifier);
      case 'card':
        return this.parseCardBlock(props, headerText, bodyPart);
      case 'notification':
        return this.parseNotificationBlock(props, headerText, bodyPart, modifier);
      case 'story':
        return this.parseStoryBlock(props, headerText, bodyPart);
      case 'button':
        return this.parseButtonBlock(props, headerText, bodyPart);
      case 'choices':
        return this.parseChoicesBlock(props, headerText, bodyPart);
      case 'forum-post':
        return this.parseForumPostBlock(props, headerText, bodyPart);
      case 'lock-notification':
        return this.parseLockNotificationBlock(props, headerText, bodyPart);
      case 'facebook-post':
        return this.parseFacebookPostBlock(props, headerText, bodyPart);
      case 'sidebar-ad':
        return this.parseSidebarAdBlock(props, headerText, bodyPart);
      case 'youtube-video':
      case 'video':
        return this.parseVideoBlock(props, headerText, bodyPart);
      case 'polymarket':
        return this.parsePolymarketBlock(props, headerText, bodyPart);
      case 'steam-patch-notes':
        return this.parseSteamPatchNotesBlock(props, headerText, bodyPart);
      case 'irc-chat':
        return this.parseIrcChatBlock(props, headerText, bodyPart);
      case 'nextdoor-post':
        return this.parseNextdoorPostBlock(props, headerText, bodyPart);
      case 'craigslist-listing':
        return this.parseCraigslistListingBlock(props, headerText, bodyPart);
      case 'marketplace-listing':
        return this.parseMarketplaceListingBlock(props, headerText, bodyPart);
      case 'popup':
        return this.parsePopupBlock(props, headerText, bodyPart);
      case 'search-results':
        return this.parseSearchResultsBlock(props, headerText, bodyPart);
      case 'embed':
        return this.parseEmbedBlock(props, headerText, bodyPart);
      case 'facebook-event':
        return this.parseFacebookEventBlock(props, headerText, bodyPart);
      case 'podcast':
        return this.parsePodcastBlock(props, headerText, bodyPart);
      case 'if':
        return this.parseConditionalBlock(modifier, bodyPart || headerPart);
      case 'ambient':
        return { type: 'ambient', ...props };
      case 'transition':
        return { type: 'transition', ...props };
      default:
        return {
          type: 'custom',
          blockType: type,
          modifier,
          props,
          content: bodyPart || headerText.join('\n')
        };
    }
  }

  static parseSocialPostBlock(props, headerText, body) {
    // Header text lines: @username, Display Name
    const username = headerText.find(l => l.startsWith('@'))?.slice(1) || 'user';
    const displayName = headerText.find(l => !l.startsWith('@')) || username;

    // Body contains the post text, then stats, and optionally a community note
    const bodyLines = (body || '').split('\n');
    const postLines = [];
    const stats = {};
    let communityNote = false;
    let communityNoteText = '';
    let inCommunityNote = false;
    const communityNoteLines = [];

    for (const line of bodyLines) {
      // Check for community note delimiter
      if (line.trim() === '---community-note---') {
        inCommunityNote = true;
        communityNote = true;
        continue;
      }

      if (inCommunityNote) {
        // Everything after the delimiter is community note text
        if (line.trim()) {
          communityNoteLines.push(line);
        }
      } else {
        const statMatch = line.match(/^(likes|reposts|retweets|replies|views):\s*(.*)$/i);
        if (statMatch) {
          // Normalize 'retweets' to 'reposts'
          const statName = statMatch[1].toLowerCase() === 'retweets' ? 'reposts' : statMatch[1].toLowerCase();
          stats[statName] = statMatch[2];
        } else if (line.trim()) {
          postLines.push(line);
        }
      }
    }

    if (communityNoteLines.length > 0) {
      communityNoteText = communityNoteLines.join('\n');
    }

    return {
      type: 'social-post',
      username,
      displayName,
      verified: props.verified || false,
      timestamp: props.timestamp || '',
      avatar: props.avatar || null,
      content: postLines.join('\n'),
      images: Array.isArray(props.images) ? props.images : [],
      imageAlts: Array.isArray(props.imageAlts) ? props.imageAlts : [],
      actions: this.parseActions(props.action),
      communityNote,
      communityNoteText,
      ...stats
    };
  }

  static parsePostBlock(props, headerText, body) {
    const username = headerText.find(l => l.startsWith('@'))?.slice(1) ||
                     headerText[0] || 'user';

    const bodyLines = (body || '').split('\n');
    const captionLines = [];
    const stats = {};

    for (const line of bodyLines) {
      const statMatch = line.match(/^(likes|comments|shares):\s*(.*)$/i);
      if (statMatch) {
        stats[statMatch[1].toLowerCase()] = statMatch[2];
      } else if (line.trim()) {
        captionLines.push(line);
      }
    }

    return {
      type: 'post',
      username,
      avatar: props.avatar || null,
      image: props.image || null,
      imageAlt: props.imageAlt || '',
      timestamp: props.timestamp || '',
      content: captionLines.join('\n'),
      actions: this.parseActions(props.action),
      ...stats
    };
  }

  static parseProfileBlock(props, headerText, body) {
    const name = headerText[0] || 'User';
    const headline = headerText.slice(1).join(' | ') || '';

    return {
      type: 'profile',
      name,
      headline,
      avatar: props.avatar || null,
      timestamp: props.timestamp || '',
      content: body || '',
      reactions: props.reactions || '',
      comments: props.comments || '',
      reposts: props.reposts || '',
      actions: this.parseActions(props.action),
      ...props
    };
  }

  static parseArticleBlock(props, headerText, body) {
    return {
      type: 'article',
      headline: props.headline || headerText[0] || 'Article',
      source: props.source || '',
      author: props.author || '',
      timestamp: props.timestamp || '',
      image: props.image || null,
      newsPreset: props.newsPreset || props.preset || 'custom',
      accentColor: props.accentColor || props.color || '#c00',
      fontStyle: props.fontStyle || props.font || 'serif',
      content: body || '',
      actions: this.parseActions(props.action)
    };
  }

  static parseEmailBlock(props, headerText, body) {
    return {
      type: 'email',
      from: props.from || '',
      fromName: props.from_name || props.fromName || '',
      to: props.to || '',
      subject: props.subject || 'No Subject',
      timestamp: props.timestamp || '',
      content: body || '',
      actions: this.parseActions(props.action)
    };
  }

  static parseMessageBlock(props, headerText, body, modifier) {
    const defaultDirection = modifier || 'incoming';

    // Parse multi-message format from body
    // Format: < or > for direction, optional [sender|avatar], optional [timestamp], then content
    // Examples:
    //   < Hello there
    //   >[sender|avatar] [10:30 AM] Message content
    //   <[Mom|https://example.com/avatar.jpg] How are you?
    const messages = [];
    const bodyLines = (body || '').split('\n');

    for (const line of bodyLines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      // Match: direction marker, optional [sender|avatar], optional [timestamp], content
      const msgMatch = trimmed.match(/^([<>])(?:\[([^|]*)\|([^\]]*)\])?\s*(?:\[([^\]]+)\])?\s*(.*)$/);
      if (msgMatch) {
        const [, dir, sender, avatar, timestamp, content] = msgMatch;
        messages.push({
          direction: dir === '>' ? 'outgoing' : 'incoming',
          sender: sender || '',
          avatar: avatar || '',
          timestamp: timestamp || '',
          content: content || ''
        });
      } else {
        // Fallback: treat as content for default direction
        messages.push({
          direction: defaultDirection,
          sender: '',
          avatar: '',
          timestamp: '',
          content: trimmed
        });
      }
    }

    // If no messages parsed, create one from headerText
    if (messages.length === 0) {
      const content = headerText.join('\n');
      messages.push({
        direction: defaultDirection,
        sender: '',
        avatar: '',
        timestamp: props.timestamp || '',
        content
      });
    }

    return {
      type: 'message',
      sender: props.sender || '',
      avatar: props.avatar || '',
      messages,
      actions: this.parseActions(props.action)
    };
  }

  static parseCardBlock(props, headerText, body) {
    return {
      type: 'card',
      title: props.title || headerText[0] || '',
      subtitle: props.subtitle || '',
      image: props.image || null,
      content: body || '',
      actions: this.parseActions(props.action)
    };
  }

  static parseNotificationBlock(props, headerText, body, modifier) {
    return {
      type: 'notification',
      notificationType: modifier || props.type || 'info',
      content: body || headerText.join('\n'),
      actions: this.parseActions(props.action)
    };
  }

  static parseStoryBlock(props, headerText, body) {
    const username = headerText.find(l => l.startsWith('@'))?.slice(1) || 'user';
    return {
      type: 'story',
      username,
      image: props.image || null,
      timestamp: props.timestamp || '',
      avatar: props.avatar || null,
      actions: this.parseActions(props.action)
    };
  }

  static parseButtonBlock(props, headerText, body) {
    return {
      type: 'button',
      text: props.text || 'Button',
      target: props.target || '',
      buttonColor: props.buttonColor || ''
    };
  }

  static parseChoicesBlock(props, headerText, body) {
    // Combine header and body to look for both prompt and choices
    // Prompt is any non-button text, choices are button definitions
    const allLines = [...headerText, ...(body || '').split('\n')];

    const choices = [];
    const promptLines = [];

    for (const line of allLines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      // Check if it's a button definition: [!Button Text](target-page)
      const buttonMatch = trimmed.match(/^\[!([^\]]+)\]\(([^()]*(?:\([^()]*\)[^()]*)*)\)$/);
      if (buttonMatch) {
        choices.push({
          text: buttonMatch[1],
          target: buttonMatch[2]
        });
      } else if (trimmed !== '---') {
        // Non-button, non-separator text is part of the prompt
        promptLines.push(line);
      }
    }

    return {
      type: 'choices',
      prompt: promptLines.join('\n').trim(),
      buttonColor: props.buttonColor || '',
      choices
    };
  }

  static parseForumPostBlock(props, headerText, body) {
    // Header: r/subreddit, u/username
    const subreddit = headerText.find(l => l.startsWith('r/'))?.slice(2) || props.subreddit || 'community';
    const username = headerText.find(l => l.startsWith('u/'))?.slice(2) || props.username || 'user';
    const title = headerText.find(l => !l.startsWith('r/') && !l.startsWith('u/')) || props.title || '';

    const bodyLines = (body || '').split('\n');
    const contentLines = [];
    const stats = {};
    const commentsList = [];
    let inCommentsSection = false;

    for (const line of bodyLines) {
      // Check for comments delimiter
      if (line.trim() === '---comments---') {
        inCommentsSection = true;
        continue;
      }

      if (inCommentsSection) {
        // Parse comment format: u/username | upvotes | content
        const commentMatch = line.match(/^u\/([^\|]+)\s*\|\s*([^\|]*)\s*\|\s*(.*)$/);
        if (commentMatch) {
          commentsList.push({
            username: commentMatch[1].trim(),
            upvotes: commentMatch[2].trim(),
            content: commentMatch[3].trim()
          });
        }
      } else {
        const statMatch = line.match(/^(upvotes|comments):\s*(.*)$/i);
        if (statMatch) {
          stats[statMatch[1].toLowerCase()] = statMatch[2];
        } else if (line.trim()) {
          contentLines.push(line);
        }
      }
    }

    return {
      type: 'forum-post',
      subreddit,
      username,
      title,
      timestamp: props.timestamp || '',
      content: contentLines.join('\n'),
      commentCount: stats.comments || '',
      commentsList,
      actions: this.parseActions(props.action),
      ...stats
    };
  }

  static parseLockNotificationBlock(props, headerText, body) {
    return {
      type: 'lock-notification',
      appName: props.appName || props.app || headerText[0] || 'App',
      appIcon: props.appIcon || props.icon || '',
      bubbleColor: props.bubbleColor || props.color || '#007aff',
      timestamp: props.timestamp || 'now',
      title: props.title || '',
      content: body || headerText.slice(1).join('\n'),
      action1Label: props.action1Label || '',
      action2Label: props.action2Label || '',
      actions: this.parseActions(props.action)
    };
  }

  static parseFacebookPostBlock(props, headerText, body) {
    const displayName = headerText[0] || props.displayName || 'User';

    const bodyLines = (body || '').split('\n');
    const contentLines = [];
    const stats = {};

    for (const line of bodyLines) {
      const statMatch = line.match(/^(likes|comments|shares):\s*(.*)$/i);
      if (statMatch) {
        stats[statMatch[1].toLowerCase()] = statMatch[2];
      } else if (line.trim()) {
        contentLines.push(line);
      }
    }

    return {
      type: 'facebook-post',
      displayName,
      avatar: props.avatar || '',
      timestamp: props.timestamp || '',
      privacy: props.privacy || 'public',
      content: contentLines.join('\n'),
      image: props.image || '',
      actions: this.parseActions(props.action),
      ...stats
    };
  }

  static parseSidebarAdBlock(props, headerText, body) {
    return {
      type: 'sidebar-ad',
      adStyle: props.adStyle || props.style || 'banner',
      headline: props.headline || headerText[0] || '',
      description: body || '',
      image: props.image || '',
      buttonText: props.buttonText || props.button || 'Learn More',
      buttonTarget: props.buttonTarget || props.target || '',
      sponsorName: props.sponsorName || props.sponsor || '',
      sponsorLogo: props.sponsorLogo || '',
      actions: this.parseActions(props.action)
    };
  }

  static parseVideoBlock(props, headerText, body) {
    const source = (props.source || props.platform || 'youtube').toLowerCase();
    return {
      type: 'video',
      source: source, // 'youtube' or 'twitch'
      videoId: props.videoId || props.id || '',
      title: props.title || headerText[0] || 'Video',
      channelName: props.channelName || props.channel || 'Channel',
      views: props.views || '',
      uploadDate: props.uploadDate || props.date || '',
      thumbnail: props.thumbnail || '',
      // Twitch-specific fields
      streamerName: props.streamerName || props.streamer || props.channelName || props.channel || '',
      game: props.game || props.category || '',
      viewers: props.viewers || '',
      isLive: props.isLive !== undefined ? props.isLive : (props.live !== undefined ? props.live : true),
      actions: this.parseActions(props.action)
    };
  }

  static parsePolymarketBlock(props, headerText, body) {
    // Parse outcomes from body if provided
    // Format: Yes: 65% or Outcome A: 65%
    const outcomes = [];
    const bodyLines = (body || '').split('\n');

    for (const line of bodyLines) {
      const outcomeMatch = line.trim().match(/^([^:]+):\s*(\d+(?:\.\d+)?)\s*%?$/);
      if (outcomeMatch) {
        outcomes.push({
          label: outcomeMatch[1].trim(),
          probability: parseFloat(outcomeMatch[2])
        });
      }
    }

    // If no outcomes parsed from body, use props or defaults
    if (outcomes.length === 0) {
      const yesProb = parseFloat(props.yesProb || props.yes || 50);
      const noProb = parseFloat(props.noProb || props.no || (100 - yesProb));
      outcomes.push({ label: 'Yes', probability: yesProb });
      outcomes.push({ label: 'No', probability: noProb });
    }

    return {
      type: 'polymarket',
      question: props.question || headerText[0] || 'Will this happen?',
      description: props.description || '',
      outcomes: outcomes,
      volume: props.volume || props.liquidity || '',
      endDate: props.endDate || props.resolves || props.expires || '',
      category: props.category || '',
      comments: props.comments || '',
      icon: props.icon || '',
      actions: this.parseActions(props.action)
    };
  }

  static parseSteamPatchNotesBlock(props, headerText, body) {
    // Parse sections from body
    // Format:
    // ## Section Title
    // - Change item
    // - Another change
    const sections = [];
    let currentSection = null;
    const bodyLines = (body || '').split('\n');

    for (const line of bodyLines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      // Check for section header (## Title or ### Title)
      const sectionMatch = trimmed.match(/^#{2,3}\s+(.+)$/);
      if (sectionMatch) {
        if (currentSection) {
          sections.push(currentSection);
        }
        currentSection = {
          title: sectionMatch[1],
          items: []
        };
      } else if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
        // Change item
        const item = trimmed.slice(2).trim();
        if (currentSection) {
          currentSection.items.push(item);
        } else {
          // Create default section if none exists
          currentSection = { title: 'Changes', items: [item] };
        }
      } else if (currentSection) {
        // Continuation of previous item or standalone text
        currentSection.items.push(trimmed);
      }
    }

    // Push final section
    if (currentSection) {
      sections.push(currentSection);
    }

    return {
      type: 'steam-patch-notes',
      gameName: props.gameName || props.game || headerText[0] || 'Game',
      version: props.version || '',
      date: props.date || props.timestamp || '',
      gameIcon: props.gameIcon || props.icon || '',
      gameBanner: props.gameBanner || props.banner || '',
      sections: sections,
      actions: this.parseActions(props.action)
    };
  }

  static parseIrcChatBlock(props, headerText, body) {
    // Channel from props or header
    const channel = props.channel || headerText.find(l => l.startsWith('#'))?.slice(1) || 'general';
    const topic = props.topic || '';

    // Parse messages from body
    // Format: <nickname> message content
    // Or: [timestamp] <nickname> message content
    const messages = [];
    const bodyLines = (body || '').split('\n');

    for (const line of bodyLines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      // Match: [timestamp] <nickname> content  or  <nickname> content
      const msgMatch = trimmed.match(/^(?:\[([^\]]+)\]\s*)?<([^>]+)>\s*(.*)$/);
      if (msgMatch) {
        messages.push({
          timestamp: msgMatch[1] || '',
          nickname: msgMatch[2],
          content: msgMatch[3]
        });
      }
    }

    return {
      type: 'irc-chat',
      channel,
      topic,
      messages,
      actions: this.parseActions(props.action)
    };
  }

  static parseNextdoorPostBlock(props, headerText, body) {
    return {
      type: 'nextdoor-post',
      username: props.username || props.name || headerText[0] || '',
      neighborhood: props.neighborhood || '',
      avatar: props.avatar || '',
      timestamp: props.timestamp || '',
      content: body || '',
      reactions: props.reactions || '',
      comments: props.comments || '',
      actions: this.parseActions(props.action)
    };
  }

  static parseCraigslistListingBlock(props, headerText, body) {
    return {
      type: 'craigslist-listing',
      title: props.title || headerText[0] || '',
      price: props.price || '',
      location: props.location || '',
      category: props.category || 'for sale',
      content: body || '',
      postId: props.postId || props.id || '',
      timestamp: props.timestamp || '',
      actions: this.parseActions(props.action)
    };
  }

  static parseMarketplaceListingBlock(props, headerText, body) {
    return {
      type: 'marketplace-listing',
      title: props.title || headerText[0] || '',
      price: props.price || '',
      location: props.location || '',
      image: props.image || '',
      description: props.description || body || '',
      condition: props.condition || 'good',
      sellerName: props.sellerName || props.seller || '',
      sellerAvatar: props.sellerAvatar || '',
      actions: this.parseActions(props.action)
    };
  }

  static parsePopupBlock(props, headerText, body) {
    return {
      type: 'popup',
      popupStyle: props.popupStyle || props.style || 'default',
      title: props.title || headerText[0] || '',
      content: body || '',
      buttonText: props.buttonText || props.button || 'OK',
      buttonTarget: props.buttonTarget || props.target || '',
      secondaryButton: props.secondaryButton || '',
      secondaryTarget: props.secondaryTarget || '',
      showCloseX: props.showCloseX !== 'false',
      actions: this.parseActions(props.action)
    };
  }

  static parseSearchResultsBlock(props, headerText, body) {
    // Parse results from body - format is:
    // - [Title](url)
    //   description
    const results = [];
    const lines = body.split('\n');
    let currentResult = null;

    for (const line of lines) {
      const linkMatch = line.match(/^-\s*\[([^\]]+)\]\(([^)]+)\)/);
      if (linkMatch) {
        if (currentResult) results.push(currentResult);
        currentResult = {
          title: linkMatch[1],
          url: linkMatch[2],
          description: ''
        };
      } else if (currentResult && line.trim()) {
        currentResult.description = line.trim();
      }
    }
    if (currentResult) results.push(currentResult);

    return {
      type: 'search-results',
      query: props.query || '',
      results,
      actions: this.parseActions(props.action)
    };
  }

  static parseEmbedBlock(props, headerText, body) {
    return {
      type: 'embed',
      code: body || '',
      showPreview: props.showPreview !== 'false',
      actions: this.parseActions(props.action)
    };
  }

  static parseFacebookEventBlock(props, headerText, body) {
    return {
      type: 'facebook-event',
      title: props.title || '',
      organizer: props.organizer || '',
      date: props.date || '',
      location: props.location || '',
      interested: props.interested || '0',
      going: props.going || '0',
      actions: this.parseActions(props.action)
    };
  }

  static parsePodcastBlock(props, headerText, body) {
    // Parse episodes from body - format is:
    // - Episode Title
    //   duration: XX:XX
    //   date: MMM DD
    const episodes = [];
    const lines = body.split('\n');
    let currentEpisode = null;

    for (const line of lines) {
      if (line.startsWith('-')) {
        if (currentEpisode) episodes.push(currentEpisode);
        currentEpisode = {
          title: line.slice(1).trim(),
          duration: '',
          date: ''
        };
      } else if (currentEpisode) {
        const durationMatch = line.match(/duration:\s*(.+)/);
        const dateMatch = line.match(/date:\s*(.+)/);
        if (durationMatch) currentEpisode.duration = durationMatch[1].trim();
        if (dateMatch) currentEpisode.date = dateMatch[1].trim();
      }
    }
    if (currentEpisode) episodes.push(currentEpisode);

    return {
      type: 'podcast',
      title: props.title || '',
      host: props.host || '',
      description: props.description || '',
      followers: props.followers || '',
      episodes,
      actions: this.parseActions(props.action)
    };
  }

  static parseConditionalBlock(condition, content) {
    const cond = (condition || '').trim();
    let expression;
    let m;
    if ((m = cond.match(/^visited:(.+)$/))) expression = `visited("${m[1].trim()}")`;
    else if ((m = cond.match(/^not-visited:(.+)$/))) expression = `not visited("${m[1].trim()}")`;
    else expression = cond; // bare var, !var, or a full expression

    return { type: 'conditional', expression, content };
  }
}

// Export for module usage
if (typeof module !== 'undefined' && module.exports) {
  module.exports = SimpleStoryParser;
}
