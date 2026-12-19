const fs = require('fs');
const path = require('path');

function readStylesheet(name) {
  return fs.readFileSync(path.join(__dirname, '..', 'public', 'stylesheets', name), 'utf8');
}

describe('stylesheets', () => {
  const style = readStylesheet('style.css');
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
    expect(readStylesheet('style.css')).not.toMatch(/\.nowrap/);
    const manageView = fs.readFileSync(path.join(__dirname, '..', 'views', 'manage.pug'), 'utf8');
    expect(manageView).not.toMatch(/nowrap/);
  });
});
