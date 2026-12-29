/**
 * SimpleStory game theming (the distributable story's --ds-* layer).
 * Pure resolution + validated application. No <style> injection (CSP-safe).
 * Editor chrome (--studio-*) is NOT touched by this module.
 */
const SimpleStoryTheme = (function () {
  const COLOR_KEYS = ['bg', 'surface', 'surfaceRaised', 'text', 'textMuted', 'border', 'accent'];

  // Each theme key -> the --ds-* custom properties it drives.
  const VAR_MAP = {
    bg: ['--ds-bg', '--ds-nav-bg'],
    surface: ['--ds-surface'],
    surfaceRaised: ['--ds-surface-raised'],
    text: ['--ds-text'],
    textMuted: ['--ds-text-muted'],
    border: ['--ds-border', '--ds-nav-border'],
    accent: ['--ds-accent', '--ds-accent-hover'],
  };
  const MANAGED_VARS = Object.values(VAR_MAP).reduce((a, b) => a.concat(b), []);

  const FONT_MAP = {
    system: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, system-ui, sans-serif",
    serif: "Georgia, 'Iowan Old Style', 'Times New Roman', serif",
    mono: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
    rounded: "ui-rounded, 'Segoe UI Rounded', 'Nunito', system-ui, sans-serif",
  };

  const THEME_PRESETS = {
    midnight:  { font: 'system', colors: { bg: '#0a0a0a', surface: '#141414', surfaceRaised: '#1a1a1a', text: '#e5e5e5', textMuted: '#a3a3a3', border: '#2a2a2a', accent: '#3b82f6' } },
    paper:     { font: 'serif',  colors: { bg: '#ffffff', surface: '#f5f5f5', surfaceRaised: '#ffffff', text: '#1a1a1a', textMuted: '#666666', border: '#e0e0e0', accent: '#2563eb' } },
    terminal:  { font: 'mono',   colors: { bg: '#050805', surface: '#0a120a', surfaceRaised: '#0e160e', text: '#7cfc9a', textMuted: '#4f9a64', border: '#1b3a1b', accent: '#39ff70' } },
    parchment: { font: 'serif',  colors: { bg: '#f4ecd8', surface: '#efe6cf', surfaceRaised: '#faf3e0', text: '#3b2f1e', textMuted: '#6b5a3e', border: '#d8c9a8', accent: '#9a6b3f' } },
    dusk:      { font: 'system', colors: { bg: '#15131f', surface: '#1d1a2e', surfaceRaised: '#252138', text: '#e8e4f5', textMuted: '#a79fc4', border: '#332c4d', accent: '#a78bfa' } },
  };

  // Strict allowlist: hex (3/4/6/8), rgb[a], hsl[a], or a CSS named color.
  const HEX = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
  const RGB = /^rgba?\(\s*\d{1,3}%?\s*,\s*\d{1,3}%?\s*,\s*\d{1,3}%?\s*(,\s*(0|1|0?\.\d+|\d{1,3}%)\s*)?\)$/i;
  const HSL = /^hsla?\(\s*\d{1,3}(\.\d+)?\s*,\s*\d{1,3}%\s*,\s*\d{1,3}%\s*(,\s*(0|1|0?\.\d+|\d{1,3}%)\s*)?\)$/i;
  const NAMED = new Set(['white','black','red','green','blue','yellow','orange','purple','pink','gray','grey','brown','cyan','magenta','teal','navy','maroon','olive','lime','aqua','silver','gold','beige','ivory','coral','salmon','crimson','indigo','violet','tan','transparent','rebeccapurple','tomato','khaki','orchid','plum','turquoise','slategray','slategrey','darkslategray','midnightblue','royalblue','steelblue','forestgreen','seagreen','firebrick','sienna','chocolate','wheat']);

  function isValidColor(v) {
    if (typeof v !== 'string') return false;
    const s = v.trim();
    if (!s || s.length > 64) return false;
    if (HEX.test(s) || RGB.test(s) || HSL.test(s)) return true;
    return NAMED.has(s.toLowerCase());
  }

  // Flatten one theme object -> { colors, font } (preset overlaid with explicit colors).
  function flatten(theme) {
    if (!theme || theme.inherit) return { colors: {}, font: undefined };
    const out = { colors: {}, font: undefined };
    const preset = theme.preset && THEME_PRESETS[theme.preset];
    if (preset) { Object.assign(out.colors, preset.colors); out.font = preset.font; }
    if (theme.colors) COLOR_KEYS.forEach(k => { if (theme.colors[k] != null) out.colors[k] = theme.colors[k]; });
    if (theme.font) out.font = theme.font;
    return out;
  }

  function resolveTheme(storyTheme, pageTheme) {
    const story = flatten(storyTheme);
    // A page with inherit:true contributes nothing; otherwise it overlays story.
    const page = (pageTheme && pageTheme.inherit) ? { colors: {}, font: undefined } : flatten(pageTheme);
    const colors = Object.assign({}, story.colors, page.colors);
    const font = page.font || story.font;
    const storyActive = !!(storyTheme && !storyTheme.inherit && (storyTheme.preset || (storyTheme.colors && Object.keys(storyTheme.colors).length) || storyTheme.font));
    const pageActive = !!(pageTheme && !pageTheme.inherit && (pageTheme.preset || (pageTheme.colors && Object.keys(pageTheme.colors).length) || pageTheme.font));
    return { colors, font, custom: storyActive || pageActive };
  }

  function applyTo(rootEl, effective) {
    if (!rootEl) return;
    // Clear any prior overrides so stale page colors don't leak across navigation.
    MANAGED_VARS.forEach(v => rootEl.style.removeProperty(v));
    rootEl.style.removeProperty('font-family');
    if (!effective) return;
    COLOR_KEYS.forEach(k => {
      const val = effective.colors[k];
      if (val != null && isValidColor(val)) VAR_MAP[k].forEach(cssVar => rootEl.style.setProperty(cssVar, val));
    });
    if (effective.font && FONT_MAP[effective.font]) rootEl.style.fontFamily = FONT_MAP[effective.font];
  }

  return { THEME_PRESETS, FONT_MAP, MANAGED_VARS, COLOR_KEYS, isValidColor, resolveTheme, applyTo };
})();

if (typeof window !== 'undefined') window.SimpleStoryTheme = SimpleStoryTheme;
if (typeof module !== 'undefined' && module.exports) module.exports = SimpleStoryTheme;
