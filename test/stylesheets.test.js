const fs = require('fs');
const path = require('path');

const { readStylesheet, readSharedStyles, SHARED_FILES } = require('./helpers-stylesheets');

describe('stylesheets', () => {
  const style = readSharedStyles();
  const manage = readStylesheet('manage.css');

  it('does not fix the header height or float the nav', () => {
    expect(style).not.toMatch(/height:\s*51px/);
    expect(style).not.toMatch(/float:\s*left/);
  });

  it('lays out the header nav with a wrapping flex container', () => {
    expect(style).toMatch(/flex-wrap:\s*wrap/);
  });

  it('uses responsive page padding with a wider breakpoint', () => {
    expect(style).toMatch(/#main\s*\{[^}]*padding:\s*24px 16px/);
    expect(style).toMatch(/@media \(min-width: 600px\)/);
  });

  it('does not apply the stray global form and subtext left margins', () => {
    expect(manage).not.toMatch(/^form\s*\{/m);
    expect(manage).not.toMatch(/margin-left:\s*40px/);
  });

  it('lets the event title wrap', () => {
    expect(style).not.toMatch(/\.nowrap/);
    const manageView = fs.readFileSync(path.join(__dirname, '..', 'views', 'manage.pug'), 'utf8');
    expect(manageView).not.toMatch(/nowrap/);
  });

  describe('consolidation', () => {
    const stylesDir = path.join(__dirname, '..', 'public', 'stylesheets');
    const viewsDir = path.join(__dirname, '..', 'views');
    const allCss = () => fs.readdirSync(stylesDir).filter((f) => f.endsWith('.css'));
    const rootBlock = style.match(/:root\s*\{[^}]*\}/);

    it('no longer ships a separate registration stylesheet', () => {
      expect(allCss()).not.toContain('registration.css');
    });

    it('defines design tokens as custom properties on :root', () => {
      expect(rootBlock).not.toBeNull();
      expect(rootBlock[0]).toMatch(/--color-primary:/);
      expect(rootBlock[0]).toMatch(/--color-focus:/);
      expect(rootBlock[0]).toMatch(/--color-border:/);
    });

    it('declares each brand color only once, in the :root tokens', () => {
      allCss().forEach((file) => {
        const raw = readStylesheet(file);
        const css = rootBlock ? raw.replace(rootBlock[0], '') : raw;
        expect(css).not.toMatch(/#1C2541|#F4F6FA|#B3265F|#1F6F63|#E8B931/i);
      });
    });

    it('replaces the legacy teal palette with the name-draw palette', () => {
      expect(rootBlock[0]).toMatch(/#1C2541/i);
      expect(rootBlock[0]).toMatch(/--color-primary:\s*#B3265F/i);
      expect(rootBlock[0]).toMatch(/#F4F6FA/i);
      expect(rootBlock[0]).toMatch(/#1F6F63/i);
      expect(rootBlock[0]).toMatch(/#E8B931/i);
      allCss().forEach((file) => {
        expect(readStylesheet(file)).not.toMatch(/#4B99AD|#88D5E9|#9FD4E4|#EDFBFB|#5a9fb5/i);
      });
    });

    it('defines semantic state colors and a type scale as tokens', () => {
      expect(rootBlock[0]).toMatch(/--color-state-shipped:/);
      expect(rootBlock[0]).toMatch(/--color-state-received:/);
      expect(rootBlock[0]).toMatch(/--font-display:.*Bricolage Grotesque/);
      expect(rootBlock[0]).toMatch(/--font-family-base:.*Atkinson Hyperlegible/);
      expect(rootBlock[0]).toMatch(/--font-size-base:\s*16px/);
      expect(rootBlock[0]).toMatch(/--font-size-lg:/);
    });

    it('uses a unitless body line-height', () => {
      expect(style).toMatch(/body\s*\{[^}]*line-height:\s*1\.5\s*;/);
    });

    it('has a flat header with no gradient or text-shadow', () => {
      expect(style).not.toMatch(/linear-gradient/);
      expect(style).not.toMatch(/text-shadow/);
    });

    it('takes the shipped and received pill colors from the state tokens', () => {
      expect(manage).toMatch(/\.status-pill\.shipped[^}]*var\(--color-state-shipped/);
      expect(manage).toMatch(/\.status-pill\.received[^}]*var\(--color-state-received/);
    });

    it('limits motion and respects prefers-reduced-motion', () => {
      expect(style).toMatch(/prefers-reduced-motion:\s*reduce/);
    });

    it('defines shared form styles exactly once, in components.css', () => {
      expect(readStylesheet('components.css')).toMatch(/\.form-style-1\s*\{/);
      expect(manage).not.toMatch(/\.form-style-1/);
      expect(style).toMatch(/\[disabled\]/);
      expect(style).toMatch(/textarea/);
    });

    it('lets form controls inherit the body font', () => {
      allCss().forEach((file) => {
        expect(readStylesheet(file)).not.toMatch(/Lucida/);
      });
      expect(style).toMatch(/font:\s*inherit/);
    });

    it('has no vendor-prefixed declarations', () => {
      allCss().forEach((file) => {
        expect(readStylesheet(file)).not.toMatch(/^\s*-(moz|webkit|ms|o)-/m);
      });
    });

    it('has no dead or invalid rules', () => {
      allCss().forEach((file) => {
        const css = readStylesheet(file);
        expect(css).not.toMatch(/font-weight:\s*none/);
        expect(css).not.toMatch(/\.float-right|\.bold(\s|\{|,|$)/);
        expect(css).not.toMatch(/^\.(left|right|up)\s*\{/m);
      });
    });

    it('no longer ships the unused arrow rules', () => {
      expect(style).not.toMatch(/\.arrow\b/);
      expect(style).not.toMatch(/\.down\b/);
    });

    it('splits shared styles into tokens, base and components files', () => {
      expect(allCss().sort()).toEqual(['base.css', 'components.css', 'manage.css', 'tokens.css']);
      SHARED_FILES.filter((f) => f !== 'tokens.css').forEach((file) => {
        expect(readStylesheet(file)).not.toMatch(/:root\s*\{/);
      });
      expect(readStylesheet('tokens.css')).toMatch(/^:root\s*\{/m);
    });

    it('does not define the generic .card class anywhere', () => {
      allCss().forEach((file) => {
        expect(readStylesheet(file)).not.toMatch(/\.card\b/);
      });
      expect(manage).toMatch(/\.manage \.panel\s*\{/);
    });

    it('has no hard-coded colors outside the tokens file', () => {
      allCss().filter((f) => f !== 'tokens.css').forEach((file) => {
        expect(readStylesheet(file)).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      });
    });

    it('scopes every manage.css rule under .manage', () => {
      const selectors = manage
        .replace(/\{[^}]*\}/g, '{}')
        .split('{}')
        .map((s) => s.trim())
        .filter(Boolean);
      expect(selectors.length).toBeGreaterThan(0);
      selectors.forEach((group) => {
        group.split(',').forEach((sel) => {
          expect(sel.trim()).toMatch(/^\.manage(\s|$|\.|:)/);
        });
      });
    });

    it('does not define bare global element selectors in page stylesheets', () => {
      expect(manage).not.toMatch(/^(h1|h2|h3|p|form|input)[\s,{]/m);
    });

    it('declares a head block in the layout for page stylesheets', () => {
      const layout = fs.readFileSync(path.join(viewsDir, 'layout.pug'), 'utf8');
      expect(layout).toMatch(/^\s*block head\s*$/m);
    });

    it('does not emit stylesheet links from inside block content', () => {
      fs.readdirSync(viewsDir)
        .filter((f) => f.endsWith('.pug') && f !== 'layout.pug')
        .forEach((file) => {
          const src = fs.readFileSync(path.join(viewsDir, file), 'utf8');
          const content = src.split(/^block content\s*$/m)[1] || '';
          expect(content).not.toMatch(/link\(rel=/);
        });
    });
  });
});
