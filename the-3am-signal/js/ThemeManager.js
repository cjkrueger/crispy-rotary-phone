/**
 * ThemeManager - Handles theme preference detection, storage, and switching
 */
class ThemeManager {
  constructor(options = {}) {
    this.storageKey = options.storageKey || 'simplestory_theme';
    this.defaultTheme = options.defaultTheme || 'system';
    this.onChange = options.onChange || (() => {});

    this.mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    this.currentTheme = null;

    this.init();
  }

  init() {
    // Listen for system preference changes
    this.mediaQuery.addEventListener('change', () => this.applyTheme());

    // Apply saved or default theme
    this.applyTheme();
  }

  /**
   * Get the user's stored preference or default
   */
  getStoredPreference() {
    return SimpleStoryUtils.safeLocalStorage(this.storageKey) || this.defaultTheme;
  }

  /**
   * Get the effective theme (resolves 'system' to actual value)
   */
  getEffectiveTheme() {
    const preference = this.getStoredPreference();
    if (preference === 'system') {
      return this.mediaQuery.matches ? 'dark' : 'light';
    }
    return preference;
  }

  /**
   * Apply the current theme to the document
   */
  applyTheme() {
    const theme = this.getEffectiveTheme();
    document.documentElement.setAttribute('data-theme', theme);
    this.currentTheme = theme;
    this.onChange(theme, this.getStoredPreference());
  }

  /**
   * Set theme preference ('light', 'dark', or 'system')
   */
  setTheme(preference) {
    SimpleStoryUtils.safeLocalStorage(this.storageKey, preference);
    this.applyTheme();
  }

  /**
   * Toggle between light and dark (ignores system)
   */
  toggle() {
    const current = this.getEffectiveTheme();
    this.setTheme(current === 'dark' ? 'light' : 'dark');
  }

  /**
   * Get current theme state for UI
   */
  getState() {
    return {
      effective: this.currentTheme,
      preference: this.getStoredPreference(),
      systemPrefersDark: this.mediaQuery.matches
    };
  }
}

// Export for module systems
if (typeof module !== 'undefined' && module.exports) {
  module.exports = ThemeManager;
}
