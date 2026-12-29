/**
 * SimpleStory Validators
 * Validation utilities for project data to prevent malformed imports
 */
const MAX_META_LENGTH = 1000;

const SimpleStoryValidators = {
  MAX_META_LENGTH,

  /**
   * Validate complete project structure
   * @param {Object} data - Project data to validate
   * @throws {Error} If validation fails with descriptive message
   * @returns {boolean} True if valid
   */
  validateProject(data) {
    if (!data || typeof data !== 'object') {
      throw new Error('Project must be an object');
    }

    // Validate meta section
    if (!data.meta || typeof data.meta !== 'object') {
      throw new Error('Project must have a "meta" object');
    }

    this.validateMeta(data.meta);

    // Validate pages array
    if (!data.pages || !Array.isArray(data.pages)) {
      throw new Error('Project must have a "pages" array');
    }

    if (data.pages.length === 0) {
      throw new Error('Project must have at least one page');
    }

    // Validate each page
    data.pages.forEach((page, index) => {
      try {
        this.validatePage(page, index);
      } catch (error) {
        throw new Error(`Page ${index} (${page?.id || 'unknown'}): ${error.message}`);
      }
    });

    // Validate page ID uniqueness
    const pageIds = data.pages.map(p => p.id);
    const duplicates = pageIds.filter((id, index) => pageIds.indexOf(id) !== index);
    if (duplicates.length > 0) {
      throw new Error(`Duplicate page IDs found: ${duplicates.join(', ')}`);
    }

    return true;
  },

  /**
   * Validate project metadata
   * @param {Object} meta - Meta object to validate
   * @throws {Error} If validation fails
   */
  validateMeta(meta) {
    // Name is optional but if present must be string
    if (meta.name !== undefined && typeof meta.name !== 'string') {
      throw new Error('meta.name must be a string');
    }

    // Author is optional but if present must be string
    if (meta.author !== undefined && typeof meta.author !== 'string') {
      throw new Error('meta.author must be a string');
    }

    // Description is optional but if present must be string
    if (meta.description !== undefined && typeof meta.description !== 'string') {
      throw new Error('meta.description must be a string');
    }

    // Version is optional but if present must be string
    if (meta.version !== undefined && typeof meta.version !== 'string') {
      throw new Error('meta.version must be a string');
    }

    // Q9b: saved Play-mode start states. Optional; when present, an array of
    // { name, values } entries — a string name and an object of values each.
    if (meta.startStates !== undefined) {
      if (!Array.isArray(meta.startStates)) {
        throw new Error('meta.startStates must be an array');
      }
      meta.startStates.forEach((state, index) => {
        if (!state || typeof state !== 'object' || Array.isArray(state)) {
          throw new Error(`meta.startStates[${index}] must be an object`);
        }
        if (typeof state.name !== 'string' || state.name === '') {
          throw new Error(`meta.startStates[${index}].name must be a non-empty string`);
        }
        if (state.name.trim().toLowerCase() === 'default') {
          throw new Error(`meta.startStates[${index}].name must not be "default"`);
        }
        if (!state.values || typeof state.values !== 'object' || Array.isArray(state.values)) {
          throw new Error(`meta.startStates[${index}].values must be an object`);
        }
        Object.getOwnPropertyNames(state.values).forEach((key) => {
          if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
            throw new Error(`meta.startStates[${index}].values must not contain the reserved key "${key}"`);
          }
        });
      });
    }

    // Prevent excessively long metadata
    if (meta.name && meta.name.length > MAX_META_LENGTH) {
      throw new Error(`meta.name too long (max ${MAX_META_LENGTH} chars)`);
    }
    if (meta.author && meta.author.length > MAX_META_LENGTH) {
      throw new Error(`meta.author too long (max ${MAX_META_LENGTH} chars)`);
    }
    if (meta.description && meta.description.length > MAX_META_LENGTH) {
      throw new Error(`meta.description too long (max ${MAX_META_LENGTH} chars)`);
    }
  },

  /**
   * Validate individual page structure
   * @param {Object} page - Page data to validate
   * @param {number} index - Page index for error messages
   * @throws {Error} If validation fails
   */
  validatePage(page, index = 0) {
    if (!page || typeof page !== 'object') {
      throw new Error('Page must be an object');
    }

    // Required: id
    if (!page.id || typeof page.id !== 'string') {
      throw new Error('Page must have an "id" string');
    }

    // Validate id format (alphanumeric, hyphens, underscores only)
    if (!/^[a-zA-Z0-9_-]+$/.test(page.id)) {
      throw new Error(`Page id "${page.id}" contains invalid characters (use only letters, numbers, hyphens, underscores)`);
    }

    // Prevent excessively long page IDs
    const MAX_ID_LENGTH = 100;
    if (page.id.length > MAX_ID_LENGTH) {
      throw new Error(`Page id too long (max ${MAX_ID_LENGTH} chars)`);
    }

    // Optional: title
    if (page.title !== undefined && typeof page.title !== 'string') {
      throw new Error('Page title must be a string');
    }

    // Optional: template
    if (page.template !== undefined && typeof page.template !== 'string') {
      throw new Error('Page template must be a string');
    }

    // Accept either "content" (DSL format) or "blocks" (JSON format)
    const blocks = page.blocks || page.content;
    if (!Array.isArray(blocks)) {
      throw new Error('Page must have a "blocks" or "content" array');
    }

    // Validate blocks
    blocks.forEach((block, blockIndex) => {
      try {
        this.validateBlock(block);
      } catch (error) {
        throw new Error(`Block ${blockIndex}: ${error.message}`);
      }
    });

    // Prevent excessively large pages
    const MAX_BLOCKS = 1000;
    if (blocks.length > MAX_BLOCKS) {
      throw new Error(`Too many blocks (max ${MAX_BLOCKS})`);
    }
  },

  /**
   * Validate block structure
   * @param {Object} block - Block data to validate
   * @throws {Error} If validation fails
   */
  validateBlock(block) {
    if (!block || typeof block !== 'object') {
      throw new Error('Block must be an object');
    }

    // Required: type
    if (!block.type || typeof block.type !== 'string') {
      throw new Error('Block must have a "type" string');
    }

    // Validate type is not empty
    if (block.type.trim() === '') {
      throw new Error('Block type cannot be empty');
    }

    // Prevent excessively long type names
    const MAX_TYPE_LENGTH = 100;
    if (block.type.length > MAX_TYPE_LENGTH) {
      throw new Error(`Block type too long (max ${MAX_TYPE_LENGTH} chars)`);
    }

    // Validate common block properties
    this.validateBlockProperties(block);

    // Prevent deeply nested objects (potential DoS)
    this.validateDepth(block, 0, 10);
  },

  /**
   * Validate block properties for common issues
   * @param {Object} block - Block to validate
   */
  validateBlockProperties(block) {
    const MAX_STRING_LENGTH = 100000; // 100KB per string property
    const MAX_ARRAY_LENGTH = 1000;

    Object.entries(block).forEach(([key, value]) => {
      // Check string lengths
      if (typeof value === 'string' && value.length > MAX_STRING_LENGTH) {
        throw new Error(`Property "${key}" too long (max ${MAX_STRING_LENGTH} chars)`);
      }

      // Check array lengths
      if (Array.isArray(value) && value.length > MAX_ARRAY_LENGTH) {
        throw new Error(`Property "${key}" array too long (max ${MAX_ARRAY_LENGTH} items)`);
      }

      // Prevent functions or symbols
      if (typeof value === 'function') {
        throw new Error(`Property "${key}" cannot be a function`);
      }
      if (typeof value === 'symbol') {
        throw new Error(`Property "${key}" cannot be a symbol`);
      }
    });
  },

  /**
   * Validate object depth to prevent stack overflow
   * @param {any} obj - Object to check
   * @param {number} currentDepth - Current nesting level
   * @param {number} maxDepth - Maximum allowed depth
   * @throws {Error} If depth exceeds maximum
   */
  validateDepth(obj, currentDepth = 0, maxDepth = 10) {
    if (currentDepth > maxDepth) {
      throw new Error(`Object nesting too deep (max ${maxDepth} levels)`);
    }

    if (obj && typeof obj === 'object') {
      Object.values(obj).forEach(value => {
        if (value && typeof value === 'object') {
          this.validateDepth(value, currentDepth + 1, maxDepth);
        }
      });
    }
  },

  /**
   * Validate file size before processing
   * @param {File} file - File object to validate
   * @param {number} maxSize - Maximum size in bytes (default 10MB)
   * @throws {Error} If file is too large
   * @returns {boolean} True if valid
   */
  validateFileSize(file, maxSize = 10 * 1024 * 1024) {
    if (!file) {
      throw new Error('No file provided');
    }

    if (file.size > maxSize) {
      const sizeMB = (file.size / 1024 / 1024).toFixed(1);
      const maxMB = (maxSize / 1024 / 1024).toFixed(0);
      throw new Error(`File too large (${sizeMB}MB). Maximum size is ${maxMB}MB.`);
    }

    if (file.size === 0) {
      throw new Error('File is empty');
    }

    return true;
  },

  /**
   * Sanitize imported project data (defensive)
   * Removes potentially dangerous properties
   * @param {Object} project - Project to sanitize
   * @returns {Object} Sanitized project
   */
  sanitizeProject(project) {
    // Remove any __proto__ or constructor manipulation attempts
    const sanitized = JSON.parse(JSON.stringify(project, (key, value) => {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
        return undefined;
      }
      return value;
    }));

    return sanitized;
  }
};

// Make available globally
if (typeof window !== 'undefined') {
  window.SimpleStoryValidators = SimpleStoryValidators;
}

// Export for module usage
if (typeof module !== 'undefined' && module.exports) {
  module.exports = SimpleStoryValidators;
}
