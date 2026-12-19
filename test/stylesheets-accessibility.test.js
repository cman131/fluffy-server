const fs = require('fs');
const path = require('path');

const AA_TEXT = 4.5;
const AA_NON_TEXT = 3;

function readStylesheet(name) {
  return fs.readFileSync(path.join(__dirname, '..', 'public', 'stylesheets', name), 'utf8');
}

function channelLuminance(hex, offset) {
  const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;
  return value <= 0.03928 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
}

function luminance(hex) {
  return 0.2126 * channelLuminance(hex, 1) +
    0.7152 * channelLuminance(hex, 3) +
    0.0722 * channelLuminance(hex, 5);
}

function contrast(a, b) {
  const first = luminance(a);
  const second = luminance(b);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

function tokens(css) {
  const root = css.match(/:root\s*\{([^}]*)\}/)[1];
  const map = {};
  root.replace(/(--[\w-]+):\s*([^;]+);/g, (all, name, value) => {
    map[name] = value.trim();
    return all;
  });
  return map;
}

function blend(foreground, background, alpha) {
  const channels = [1, 3, 5].map((offset) => {
    const f = parseInt(foreground.slice(offset, offset + 2), 16);
    const b = parseInt(background.slice(offset, offset + 2), 16);
    return Math.round(f * alpha + b * (1 - alpha)).toString(16).padStart(2, '0');
  });
  return '#' + channels.join('');
}

function ruleBody(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = css.match(new RegExp('(?:^|\\n)' + escaped + '\\s*\\{([^}]*)\\}'));
  return match ? match[1] : null;
}

function declared(body, property) {
  const match = body && body.match(new RegExp('(?:^|[;\\s])' + property + ':\\s*([^;]+);'));
  return match ? match[1].trim() : null;
}

function resolve(value, map) {
  const variable = value && value.match(/^var\((--[\w-]+)\)$/);
  return variable ? resolve(map[variable[1]], map) : value;
}

describe('stylesheet accessibility', () => {
  const style = readStylesheet('style.css');
  const manage = readStylesheet('manage.css');
  const map = tokens(style);

  describe('button and link contrast', () => {
    it('meets AA for button text on the primary and hover backgrounds', () => {
      expect(contrast('#ffffff', map['--color-primary'])).toBeGreaterThanOrEqual(AA_TEXT);
      expect(contrast('#ffffff', map['--color-primary-hover'])).toBeGreaterThanOrEqual(AA_TEXT);
    });

    it('meets AA for header nav links on the header background', () => {
      const header = resolve(declared(ruleBody(style, 'header'), 'background'), map);
      const link = resolve(declared(ruleBody(style, 'header .nav li a'), 'color'), map);
      const opacity = parseFloat(declared(ruleBody(style, 'header .nav li a'), 'opacity'));
      expect(header).toMatch(/^#/);
      expect(link).toMatch(/^#/);
      expect(contrast(blend(link, header, opacity), header)).toBeGreaterThanOrEqual(AA_TEXT);
    });

    it('meets AA for disabled and read-only text', () => {
      expect(contrast(map['--color-muted'], map['--color-disabled-bg'])).toBeGreaterThanOrEqual(AA_TEXT);
    });
  });

  describe('focus indicators', () => {
    it('defines a focus ring token with enough contrast against white', () => {
      const ring = resolve('var(--color-focus-ring)', map);
      expect(ring).toMatch(/^#/);
      expect(contrast(ring, '#ffffff')).toBeGreaterThanOrEqual(AA_NON_TEXT);
    });

    it('uses a lighter ring inside the dark header', () => {
      const header = resolve(declared(ruleBody(style, 'header'), 'background'), map);
      const ring = resolve(declared(ruleBody(style, 'header :focus-visible'), 'outline-color'), map);
      expect(contrast(ring, header)).toBeGreaterThanOrEqual(AA_NON_TEXT);
    });

    it('applies one shared :focus-visible outline using the ring token', () => {
      const body = ruleBody(style, ':focus-visible');
      expect(body).not.toBeNull();
      expect(declared(body, 'outline')).toMatch(/3px solid var\(--color-focus-ring\)/);
      expect(declared(body, 'outline-offset')).toBe('2px');
    });

    it('never removes the outline from form controls', () => {
      expect(style).not.toMatch(/outline:\s*none/);
      expect(manage).not.toMatch(/outline:\s*none/);
    });

    it('uses the ring token for the form control focus border', () => {
      expect(style).toMatch(/textarea:focus,\s*\n\.form-style-1 select:focus\s*\{[^}]*border-color:\s*var\(--color-focus-ring\)/);
    });
  });

  describe('one control family', () => {
    it('styles buttons, submit inputs and a.btn-link from the same base rule', () => {
      const selectorList = style.match(/(input\[type=submit\],[^{]*)\{/)[1];
      expect(selectorList).toMatch(/input\[type=submit\]/);
      expect(selectorList).toMatch(/button/);
      expect(selectorList).toMatch(/a\.btn-link/);
    });

    it('meets AA for the shared button text on the primary background', () => {
      const text = declared(ruleBody(style, 'a.btn-link'), 'color');
      const background = resolve(declared(ruleBody(style, 'a.btn-link'), 'background'), map);
      expect(contrast(text, background)).toBeGreaterThanOrEqual(AA_TEXT);
    });

    it('does not restyle .btn-link as a separate outlined control in manage.css', () => {
      expect(manage).not.toMatch(/background-color:\s*#ffffff/);
    });

    it('does not inherit the muted link color for a.btn-link text', () => {
      expect(declared(ruleBody(style, 'a.btn-link'), 'color')).toBe('#ffffff');
    });
  });

  describe('state pills and disabled styles', () => {
    const pillTokens = ['waiting', 'shipped', 'received'].map((state) => ({
      state,
      body: ruleBody(manage, '.manage .status-pill.' + state)
    }));

    it('has no hard-coded hex colors in state pill rules', () => {
      pillTokens.forEach(({ body }) => {
        expect(body.replace(/#ffffff/gi, '')).not.toMatch(/#[0-9a-fA-F]{3,6}/);
      });
    });

    it('meets AA for every state pill text on its background', () => {
      pillTokens.forEach(({ state, body }) => {
        const color = resolve(declared(body, 'color'), map);
        const background = resolve(declared(body, 'background-color'), map);
        expect(color).toMatch(/^#/);
        expect(background).toMatch(/^#/);
        expect(contrast(color, background)).toBeGreaterThanOrEqual(AA_TEXT);
        expect(state).toBeTruthy();
      });
    });

    it('distinguishes disabled controls from read-only fields', () => {
      const readonly = ruleBody(style, '.form-style-1 input[readonly]');
      expect(readonly).not.toMatch(/dashed/);
      expect(style).toMatch(/button\[disabled\][^{]*\{[^}]*border:\s*1px dashed/);
    });
  });

  describe('motion', () => {
    it('disables transitions when the user prefers reduced motion', () => {
      expect(style).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{[^}]*transition:\s*none/);
    });
  });
});
