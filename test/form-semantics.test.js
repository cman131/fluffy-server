const path = require('path');
const pug = require('pug');

const VIEWS = path.join(__dirname, '..', 'views');

function render(view, locals) {
  return pug.renderFile(path.join(VIEWS, view + '.pug'), Object.assign({ title: 'T' }, locals));
}

// Returns the attribute string of the first tag matching `pattern`.
function findTag(html, pattern) {
  const match = html.match(pattern);
  return match ? match[0] : null;
}

const participants = [{ name: 'Ann' }, { name: 'Bob' }];

describe('form semantics', () => {
  describe('email fields', () => {
    const cases = [
      ['registration', {}],
      ['update-registration', { participant_id: '1' }],
      ['message-santa', {}],
      ['report-received', {}],
      ['report-shipping', { participants }]
    ];

    it.each(cases)('uses an email-typed, required, autocompleting input in %s', (view, locals) => {
      const tag = findTag(render(view, locals), /<input[^>]*id="email"[^>]*>/);
      expect(tag).toContain('type="email"');
      expect(tag).toContain('required');
      expect(tag).toContain('autocomplete="email"');
    });
  });

  describe('event password fields', () => {
    it('masks the password when creating an event', () => {
      const tag = findTag(render('create', {}), /<input[^>]*id="passwd"[^>]*>/);
      expect(tag).toContain('type="password"');
      expect(tag).toContain('autocomplete="new-password"');
      expect(tag).toContain('required');
    });

    it('masks the password when launching an event', () => {
      const html = render('manage', { code: 'ABC', participants: [], isStarted: false });
      const tag = findTag(html, /<input[^>]*id="passwd"[^>]*>/);
      expect(tag).toContain('type="password"');
      expect(tag).toContain('autocomplete="current-password"');
      expect(tag).toContain('required');
    });

    it('explains the purpose of the password via aria-describedby', () => {
      const html = render('create', {});
      const tag = findTag(html, /<input[^>]*id="passwd"[^>]*>/);
      const describedBy = tag.match(/aria-describedby="([^"]+)"/)[1];
      expect(html).toMatch(new RegExp('<p[^>]*id="' + describedBy + '"'));
    });
  });

  describe('textareas', () => {
    it('never carries an invalid type attribute', () => {
      const views = [
        ['create', {}],
        ['registration', {}],
        ['message-santa', {}],
        ['message-participant', { participants }]
      ];
      views.forEach(([view, locals]) => {
        expect(render(view, locals)).not.toMatch(/<textarea[^>]*type=/);
      });
    });

    it('redisplays the description, not the interests, on the create form', () => {
      const html = render('create', { description: 'Office party', interests: 'WRONG' });
      expect(html).toMatch(/<textarea[^>]*id="description"[^>]*>Office party<\/textarea>/);
      expect(html).not.toContain('WRONG');
    });

    it('marks the mailing address required with a street-address hint', () => {
      const tag = findTag(render('registration', {}), /<textarea[^>]*id="address"[^>]*>/);
      expect(tag).toContain('required');
      expect(tag).toContain('autocomplete="street-address"');
    });

    it('requires the message body', () => {
      const tag = findTag(render('message-santa', {}), /<textarea[^>]*id="messagebody"[^>]*>/);
      expect(tag).toContain('required');
    });
  });

  describe('required and autocomplete hints', () => {
    it('requires the registration name and code, and hints the name', () => {
      const html = render('registration', {});
      const name = findTag(html, /<input[^>]*id="name"[^>]*>/);
      const code = findTag(html, /<input[^>]*id="code"[^>]*>/);
      expect(name).toContain('required');
      expect(name).toContain('autocomplete="name"');
      expect(code).toContain('required');
    });

    it('requires the create form name, code and password', () => {
      const html = render('create', {});
      ['name', 'code', 'passwd'].forEach((id) => {
        expect(findTag(html, new RegExp('<input[^>]*id="' + id + '"[^>]*>'))).toContain('required');
      });
    });

    it('hides the visual required marker from assistive tech', () => {
      const html = render('registration', {});
      expect(html).not.toMatch(/<span class="required">/);
      expect(html).toContain('<span class="required" aria-hidden="true">*</span>');
    });
  });

  describe('report-shipping recipient dropdown', () => {
    const html = () => render('report-shipping', { participants, recipient: 'Bob' });
    const select = () => findTag(html(), /<select[^>]*>/);

    it('is a required select named recipient with a label', () => {
      expect(select()).toContain('name="recipient"');
      expect(select()).toContain('required');
      expect(html()).toMatch(/<label for="recipient">/);
      expect(select()).toContain('id="recipient"');
    });

    it('has a disabled empty placeholder and one option per participant', () => {
      const options = html().match(/<option[^>]*>[^<]*<\/option>/g);
      expect(options).toHaveLength(participants.length + 1);
      expect(options[0]).toContain('value=""');
      expect(options[0]).toContain('disabled');
    });

    it('keeps the preselected recipient', () => {
      const options = html().match(/<option[^>]*>[^<]*<\/option>/g);
      expect(options[2]).toContain('selected');
      expect(options[1]).not.toContain('selected');
      expect(options[0]).not.toContain('selected');
    });

    it('selects the placeholder when no recipient is preselected', () => {
      const out = render('report-shipping', { participants });
      expect(out.match(/<option[^>]*>[^<]*<\/option>/g)[0]).toContain('selected');
    });

    it('renders no radio inputs', () => {
      expect(html()).not.toContain('type="radio"');
    });
  });

  describe.each(['message-participant'])('%s recipient radio group', (view) => {
    const html = () => render(view, { participants, recipient: 'Bob' });

    it('is wrapped in a fieldset with a legend', () => {
      expect(html()).toMatch(/<fieldset[^>]*>\s*<legend>[^]*<\/legend>/);
    });

    it('has no dangling label pointing to a missing recipient element', () => {
      expect(html()).not.toContain('for="recipient"');
    });

    it('requires a choice and keeps the preselected recipient', () => {
      const radios = html().match(/<input[^>]*type="radio"[^>]*>/g);
      expect(radios).toHaveLength(2);
      radios.forEach((tag) => expect(tag).toContain('required'));
      expect(radios[1]).toContain('checked');
      expect(radios[0]).not.toContain('checked');
    });
  });

  describe('delivery estimate', () => {
    it('is a date input with a format hint', () => {
      const html = render('report-shipping', { participants, deliveryestimate: '2026-12-24' });
      const tag = findTag(html, /<input[^>]*id="deliveryestimate"[^>]*>/);
      expect(tag).toContain('type="date"');
      expect(tag).toContain('value="2026-12-24"');
      const describedBy = tag.match(/aria-describedby="([^"]+)"/)[1];
      expect(html).toMatch(new RegExp('<p[^>]*id="' + describedBy + '"'));
    });
  });

});

describe('stylesheet for form semantics', () => {
  const css = require('./helpers-stylesheets').readSharedStyles();

  it('styles readonly inputs distinctly', () => {
    expect(css).toMatch(/input\[readonly\]/);
  });

  it('resets fieldset and legend defaults inside forms', () => {
    expect(css).toMatch(/\.form-style-1 fieldset/);
    expect(css).toMatch(/\.form-style-1 legend/);
  });
});
