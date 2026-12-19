const fs = require('fs');
const path = require('path');
const pug = require('pug');
const request = require('supertest');

const VIEWS = path.join(__dirname, '..', 'views');
const LOCALS = { title: 'T', codeMinLength: 3, codeMaxLength: 12, codePattern: '\\w{3,12}' };
const participants = [{ name: 'Ann' }];

function render(view, locals) {
  return pug.renderFile(path.join(VIEWS, view + '.pug'), Object.assign({}, LOCALS, locals));
}

function codeInput(html) {
  const match = html.match(/<input[^>]*id="code"[^>]*>/);
  return match ? match[0] : null;
}

const CODE_FIELD_VIEWS = [
  ['create', {}],
  ['registration', {}],
  ['choose', {}],
  ['report-received', {}],
  ['message-santa', {}],
  ['report-shipping', { participants }],
  ['message-participant', { participants }]
];

describe('shared event code field', () => {
  describe.each(CODE_FIELD_VIEWS)('%s', (view, locals) => {
    const html = () => render(view, Object.assign({ code: 'ABC' }, locals));

    it('validates length and pattern in the browser', () => {
      const tag = codeInput(html());
      expect(tag).toContain('required');
      expect(tag).toContain('minlength="3"');
      expect(tag).toContain('maxlength="12"');
      expect(tag).toContain('pattern="\\w{3,12}"');
    });

    it('describes the rules through an existing hint element', () => {
      const markup = html();
      const describedBy = codeInput(markup).match(/aria-describedby="([^"]+)"/)[1];
      expect(markup).toMatch(new RegExp('<p[^>]*id="' + describedBy + '"'));
    });

    it('has a label bound to the input and a hidden required marker', () => {
      expect(html()).toMatch(/<label for="code">Event Code<span class="required" aria-hidden="true">\*<\/span><\/label>/);
    });

    it('keeps the code editable and prefilled', () => {
      const tag = codeInput(html());
      expect(tag).not.toContain('readonly');
      expect(tag).toContain('value="ABC"');
    });
  });

  describe('update-registration', () => {
    const html = () => render('update-registration', { code: 'ABC', participant_id: '1' });

    it('labels the static event code with a labelable element', () => {
      const markup = html();
      expect(markup).toMatch(/<label for="code-display">Event Code<\/label>/);
      expect(markup).toMatch(/<output[^>]*id="code-display"[^>]*>ABC<\/output>/);
    });

    it('still submits the code as a hidden field', () => {
      expect(html()).toMatch(/<input[^>]*type="hidden"[^>]*name="code"[^>]*value="ABC"/);
    });
  });

  describe('form layout', () => {
    it.each(CODE_FIELD_VIEWS.concat([['update-registration', { participant_id: '1' }]]))(
      'does not wrap %s fields in a list',
      (view, locals) => {
        expect(render(view, locals)).not.toMatch(/<ul class="form-style-1"/);
      }
    );

    it('uses one symmetric, readable width in the stylesheet', () => {
      const css = fs.readFileSync(path.join(__dirname, '..', 'public', 'stylesheets', 'components.css'), 'utf8');
      const rule = css.match(/\.form-style-1\s*\{([^}]*)\}/)[1];
      expect(rule).toMatch(/max-width:\s*40rem/);
      expect(rule).not.toMatch(/12px/);
    });
  });

  describe('served pages', () => {
    it('receives the code rules from the app without route changes', async () => {
      const app = require('../app');
      const res = await request(app).get('/registration');
      expect(res.text).toMatch(/<input[^>]*id="code"[^>]*minlength="3"/);
    });
  });
});
