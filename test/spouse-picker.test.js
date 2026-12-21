const fs = require('fs');
const path = require('path');
const vm = require('vm');
const pug = require('pug');

const ROOT = path.join(__dirname, '..');
const SCRIPT_PATH = path.join(ROOT, 'public', 'javascripts', 'spouse-picker.js');

function render(view, locals) {
  return pug.renderFile(path.join(ROOT, 'views', view + '.pug'), Object.assign({ title: 'T' }, locals));
}

describe('spouse picker markup', () => {
  const views = [
    ['registration', {}],
    ['update-registration', { participant_id: 'p1', spouse: 's1' }]
  ];

  it.each(views)('is no longer an inline-script html include in %s', (view, locals) => {
    const html = render(view, locals);
    expect(html).not.toContain('function lockCode');
    expect(html).not.toContain('onClick=');
    expect(html).not.toMatch(/<script>/);
  });

  it.each(views)('loads the external deferred script in %s', (view, locals) => {
    const html = render(view, locals);
    expect(html).toMatch(/<script[^>]*src="\/javascripts\/spouse-picker\.js"[^>]*defer/);
  });

  it.each(views)('provides an aria-live status region in %s', (view, locals) => {
    const html = render(view, locals);
    expect(html).toMatch(/<p[^>]*id="spouse-status"[^>]*aria-live="polite"/);
  });

  it.each(views)('offers the choices in a labelled select in %s', (view, locals) => {
    const html = render(view, locals);
    expect(html).toMatch(/<div[^>]*id="spouse-selection"[^>]*hidden[^>]*><label for="spouse-options">Who shouldn(&#39;|')t you be matched with\?<\/label><select[^>]*id="spouse-options"/);
    expect(html).toMatch(/<select[^>]*class="[^"]*\bfield-select\b[^"]*"/);
    expect(html).toMatch(/<select[^>]*name="spouse"/);
    expect(html).not.toContain('<fieldset');
    expect(html).not.toContain('type="radio"');
  });

  it.each(views)('explains the restriction without mentioning spouses in %s', (view, locals) => {
    const html = render(view, locals);
    expect(html).toMatch(/Pick one person you shouldn(&#39;|')t be assigned to or from\./);
    expect(html).toMatch(/Don(&#39;|')t match me with someone/);
    expect(html).not.toMatch(/spouse restriction/i);
  });

  it.each(views)('shows the status message right after the button in %s', (view, locals) => {
    const html = render(view, locals);
    expect(html).toMatch(/id="spouse-button"[^>]*>[^<]*<\/button><p[^>]*id="spouse-status"/);
  });

  it.each(views)('finds its parts by class so the script needs no global ids in %s', (view, locals) => {
    const html = render(view, locals);
    ['spouse-picker-button', 'spouse-picker-status', 'spouse-picker-selection', 'spouse-picker-options'].forEach((cls) => {
      expect(html).toMatch(new RegExp('class="[^"]*\\b' + cls + '\\b'));
    });
    expect(html).not.toContain('id="lock-code-button"');
  });

  it('prefixes the aria ids when asked, so a second picker on a page stays unique', () => {
    const html = pug.render(
      'include spouse-picker\n+spousePicker("p1", "", "edit-spouse")',
      { filename: path.join(ROOT, 'views', 'x.pug') }
    );
    expect(html).toContain('id="edit-spouse-button"');
    expect(html).toContain('aria-controls="edit-spouse-selection"');
    expect(html).toContain('aria-describedby="edit-spouse-help"');
    expect(html).toContain('id="edit-spouse-selection"');
    expect(html).toContain('for="edit-spouse-options"');
    expect(html).toContain('id="edit-spouse-options"');
    expect(html).not.toContain('id="spouse-');
  });

  it('passes the participant and spouse ids through data attributes', () => {
    const html = render('update-registration', { participant_id: 'p1', spouse: 's1' });
    expect(html).toMatch(/<div[^>]*class="spouse-picker"[^>]*data-participant-id="p1"[^>]*data-spouse-id="s1"/);
  });

  it('escapes participant and spouse ids in the data attributes', () => {
    const html = render('update-registration', { participant_id: '"><b>x</b>', spouse: 's1' });
    expect(html).not.toContain('<b>x</b>');
  });

  it('no longer offers a change-event-code link', () => {
    const html = render('registration', {});
    expect(html).not.toContain('change-code-link');
  });

  it('removes the legacy html include', () => {
    expect(fs.existsSync(path.join(ROOT, 'views', 'register-spouse.html'))).toBe(false);
  });
});

describe('spouse-picker.js source', () => {
  const source = fs.readFileSync(SCRIPT_PATH, 'utf8');

  it('does not use alert dialogs', () => {
    expect(source).not.toMatch(/\balert\(/);
  });

  it('is wrapped in an IIFE', () => {
    expect(source.trim()).toMatch(/^\(function \(\) \{/);
    expect(source.trim()).toMatch(/\}\)\(\);$/);
  });

  it('encodes the event code in the fetch URL', () => {
    expect(source).toContain('encodeURIComponent');
  });
});

// ---- Minimal fake DOM so the script can run under Jest's node environment ----

class FakeElement {
  constructor(tagName, document) {
    this.tagName = tagName;
    this.document = document;
    this.attributes = {};
    this.children = [];
    this.listeners = {};
    this.hidden = false;
    this.disabled = false;
    this.value = '';
    this.selected = false;
    this.type = '';
    this.name = '';
    this.className = '';
    this._text = '';
  }

  get textContent() {
    return this._text + this.children.map((c) => c.textContent).join('');
  }

  set textContent(value) {
    this._text = value;
    this.children = [];
  }

  setAttribute(name, value) {
    this.attributes[name] = String(value);
  }

  getAttribute(name) {
    return Object.prototype.hasOwnProperty.call(this.attributes, name) ? this.attributes[name] : null;
  }

  removeAttribute(name) {
    delete this.attributes[name];
  }

  appendChild(child) {
    this.children.push(child);
    return child;
  }

  addEventListener(type, fn) {
    (this.listeners[type] = this.listeners[type] || []).push(fn);
  }

  emit(type) {
    (this.listeners[type] || []).forEach((fn) => fn({ currentTarget: this }));
  }

  focus() {
    this.document.activeElement = this;
  }

  click() {
    const event = { currentTarget: this, preventDefaultCalled: false, preventDefault() { this.preventDefaultCalled = true; } };
    (this.listeners.click || []).forEach((fn) => fn(event));
    return event;
  }

  findAll(predicate, found) {
    found = found || [];
    this.children.forEach((child) => {
      if (predicate(child)) {
        found.push(child);
      }
      child.findAll(predicate, found);
    });
    return found;
  }
}

function newDocument() {
  const document = { activeElement: null };
  document.createElement = (tag) => new FakeElement(tag, document);
  document.createTextNode = (text) => {
    const node = new FakeElement('#text', document);
    node.textContent = text;
    return node;
  };
  document.querySelectorAll = () => [];
  return document;
}

// One picker inside its own form, found by class like the real markup.
function buildPicker(document, { participantId, spouseId, code }) {
  const root = new FakeElement('div', document);
  if (participantId) {
    root.setAttribute('data-participant-id', participantId);
  }
  if (spouseId) {
    root.setAttribute('data-spouse-id', spouseId);
  }
  const codeEl = new FakeElement('input', document);
  codeEl.value = code === undefined ? 'abc 1' : code;
  const form = new FakeElement('form', document);
  form.querySelector = (selector) => (selector === '[name="code"]' ? codeEl : null);
  root.closest = (selector) => (selector === 'form' ? form : null);

  const button = new FakeElement('button', document);
  const status = new FakeElement('p', document);
  const fieldset = new FakeElement('div', document);
  fieldset.hidden = true;
  const options = new FakeElement('select', document);
  fieldset.appendChild(options);
  const parts = {
    '.spouse-picker-button': button,
    '.spouse-picker-status': status,
    '.spouse-picker-selection': fieldset,
    '.spouse-picker-options': options
  };
  root.querySelector = (selector) => parts[selector] || null;

  return { root, form, codeEl, button, status, fieldset, options };
}

function buildDom(opts) {
  const document = newDocument();
  const picker = buildPicker(document, opts);
  document.querySelectorAll = (selector) => (selector === '.spouse-picker' ? [picker.root] : []);
  return Object.assign({ document }, picker);
}


function flush() {
  return new Promise((resolve) => setImmediate(resolve));
}

function runScript(dom, fetchImpl) {
  const sandbox = { document: dom.document, fetch: fetchImpl, console };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(SCRIPT_PATH, 'utf8'), sandbox);
}

function okResponse(items) {
  return Promise.resolve({ ok: true, json: () => Promise.resolve({ status: 200, items }) });
}

describe('spouse-picker.js behavior', () => {
  const people = [{ _id: 'a', name: 'Ann' }, { _id: 'b', name: 'Bob' }];

  it('does nothing when the page has no spouse picker', () => {
    const dom = buildDom({});
    dom.document.querySelectorAll = () => [];
    const fetchMock = jest.fn();
    expect(() => runScript(dom, fetchMock)).not.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not lock the event code before the participant list loads', () => {
    const dom = buildDom({});
    const fetchMock = jest.fn(() => new Promise(() => {}));
    runScript(dom, fetchMock);
    dom.button.click();
    expect(dom.codeEl.getAttribute('readonly')).toBeNull();
  });

  it('requests the participant list with the code URL-encoded', async () => {
    const dom = buildDom({ code: 'a/b c' });
    const fetchMock = jest.fn(() => okResponse(people));
    runScript(dom, fetchMock);
    dom.button.click();
    await flush();
    expect(fetchMock).toHaveBeenCalledWith('/event-participants-list/a%2Fb%20c');
  });

  it('asks for a code instead of fetching when the code is blank', () => {
    const dom = buildDom({ code: '   ' });
    const fetchMock = jest.fn();
    runScript(dom, fetchMock);
    dom.button.click();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(dom.status.textContent).toMatch(/enter your event code/i);
  });

  it('lists participants in a select with a No one option without locking the code', async () => {
    const dom = buildDom({});
    runScript(dom, jest.fn(() => okResponse(people)));
    dom.button.click();
    await flush();
    expect(dom.codeEl.getAttribute('readonly')).toBeNull();
    expect(dom.fieldset.hidden).toBe(false);
    expect(dom.status.textContent).toBe('');
    const choices = dom.options.findAll((el) => el.tagName === 'option');
    expect(choices.map((o) => o.value)).toEqual(['', 'a', 'b']);
    expect(choices[0].selected).toBe(true);
    expect(choices.filter((o) => o.selected)).toHaveLength(1);
  });

  it('clears the picker and tells the user when the code changes after loading', async () => {
    const dom = buildDom({});
    runScript(dom, jest.fn(() => okResponse(people)));
    dom.button.click();
    await flush();
    dom.codeEl.value = 'other';
    dom.codeEl.emit('input');
    expect(dom.fieldset.hidden).toBe(true);
    expect(dom.options.children).toHaveLength(0);
    expect(dom.status.textContent).toMatch(/event code changed/i);
    expect(dom.button.hidden).toBe(false);
  });

  it('keeps the picker when the code is edited back to the loaded value', async () => {
    const dom = buildDom({ code: 'abc' });
    runScript(dom, jest.fn(() => okResponse(people)));
    dom.button.click();
    await flush();
    dom.codeEl.emit('input');
    expect(dom.fieldset.hidden).toBe(false);
  });

  it('ignores code edits when no participants are loaded', () => {
    const dom = buildDom({});
    runScript(dom, jest.fn());
    dom.codeEl.emit('input');
    expect(dom.status.textContent).toBe('');
  });

  it('shows an inline message and keeps the code editable when the event does not exist', async () => {
    const dom = buildDom({});
    runScript(dom, jest.fn(() => Promise.resolve({ ok: false })));
    dom.button.click();
    await flush();
    expect(dom.status.textContent).toMatch(/event code does not exist/i);
    expect(dom.button.disabled).toBe(false);
  });

  it('shows an inline message and keeps the code editable when the request fails', async () => {
    const dom = buildDom({});
    runScript(dom, jest.fn(() => Promise.reject(new Error('offline'))));
    dom.button.click();
    await flush();
    expect(dom.status.textContent).toMatch(/could not load/i);
    expect(dom.codeEl.getAttribute('readonly')).toBeNull();
    expect(dom.button.disabled).toBe(false);
  });

  it('shows an inline message when there are no participants yet', async () => {
    const dom = buildDom({});
    runScript(dom, jest.fn(() => okResponse([])));
    dom.button.click();
    await flush();
    expect(dom.status.textContent).toMatch(/no participants yet/i);
    expect(dom.codeEl.getAttribute('readonly')).toBeNull();
    expect(dom.fieldset.hidden).toBe(true);
  });

  it('does not duplicate options when the list is loaded twice', async () => {
    const dom = buildDom({});
    runScript(dom, jest.fn(() => okResponse(people)));
    dom.button.click();
    await flush();
    dom.button.click();
    await flush();
    expect(dom.options.findAll((el) => el.tagName === 'option')).toHaveLength(3);
  });

  it('loads automatically for an existing spouse, preselects them and excludes the participant', async () => {
    const dom = buildDom({ participantId: 'a', spouseId: 'b', code: 'ABC' });
    const fetchMock = jest.fn(() => okResponse(people));
    runScript(dom, fetchMock);
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const choices = dom.options.findAll((el) => el.tagName === 'option');
    expect(choices.map((o) => o.value)).toEqual(['', 'b']);
    expect(choices.find((o) => o.selected).value).toBe('b');
  });

  it('keeps the event code editable-state untouched when editing a participant', async () => {
    const dom = buildDom({ participantId: 'a', spouseId: 'b', code: 'ABC' });
    runScript(dom, jest.fn(() => okResponse(people)));
    await flush();
    expect(dom.codeEl.getAttribute('readonly')).toBeNull();
    expect(dom.fieldset.hidden).toBe(false);
  });

  it('offers no choices when the participant is the only one in the event', async () => {
    const dom = buildDom({ participantId: 'a', code: 'ABC' });
    runScript(dom, jest.fn(() => okResponse([people[0]])));
    dom.button.click();
    await flush();
    expect(dom.status.textContent).toMatch(/no participants yet/i);
    expect(dom.fieldset.hidden).toBe(true);
  });

  it('labels every option with its participant name', async () => {
    const dom = buildDom({});
    runScript(dom, jest.fn(() => okResponse(people)));
    dom.button.click();
    await flush();
    const choices = dom.options.findAll((el) => el.tagName === 'option');
    expect(choices.map((o) => o.textContent)).toEqual(['No one', 'Ann', 'Bob']);
  });

  it('does nothing when the picker is not inside a form with a code field', () => {
    const dom = buildDom({});
    dom.root.closest = () => null;
    const fetchMock = jest.fn();
    expect(() => runScript(dom, fetchMock)).not.toThrow();
    dom.button.click();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  describe('with more than one picker on the page', () => {
    function buildTwo() {
      const document = newDocument();
      const first = buildPicker(document, { code: 'ONE' });
      const second = buildPicker(document, { code: 'TWO' });
      document.querySelectorAll = (selector) => (selector === '.spouse-picker' ? [first.root, second.root] : []);
      return { document, first, second };
    }

    it('wires each picker to its own button, code field and options', async () => {
      const dom = buildTwo();
      const fetchMock = jest.fn(() => okResponse(people));
      runScript(dom, fetchMock);
      dom.second.button.click();
      await flush();
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(fetchMock).toHaveBeenCalledWith('/event-participants-list/TWO');
      expect(dom.second.options.findAll((el) => el.tagName === 'option')).toHaveLength(3);
      expect(dom.first.options.children).toHaveLength(0);
      expect(dom.first.fieldset.hidden).toBe(true);
    });
  });

  describe('when reset for another participant', () => {
    it('reloads for the new participant and spouse', async () => {
      const dom = buildDom({ code: 'ABC' });
      const fetchMock = jest.fn(() => okResponse(people));
      runScript(dom, fetchMock);
      expect(fetchMock).not.toHaveBeenCalled();

      dom.root.setAttribute('data-participant-id', 'a');
      dom.root.setAttribute('data-spouse-id', 'b');
      dom.root.emit('spouse-picker:reset');
      await flush();

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const choices = dom.options.findAll((el) => el.tagName === 'option');
      expect(choices.map((o) => o.value)).toEqual(['', 'b']);
      expect(choices.find((o) => o.selected).value).toBe('b');
    });

    it('clears the previous participant\'s choices when the new one has no spouse', async () => {
      const dom = buildDom({ participantId: 'a', spouseId: 'b', code: 'ABC' });
      const fetchMock = jest.fn(() => okResponse(people));
      runScript(dom, fetchMock);
      await flush();
      expect(dom.fieldset.hidden).toBe(false);

      dom.root.setAttribute('data-participant-id', 'b');
      dom.root.setAttribute('data-spouse-id', '');
      dom.root.emit('spouse-picker:reset');

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(dom.fieldset.hidden).toBe(true);
      expect(dom.options.children).toHaveLength(0);
      expect(dom.status.textContent).toBe('');
      expect(dom.button.disabled).toBe(false);
    });

    it('ignores a response that arrives after the reset', async () => {
      const dom = buildDom({ participantId: 'a', spouseId: 'b', code: 'ABC' });
      let release;
      const fetchMock = jest.fn(() => new Promise((resolve) => {
        release = () => resolve({ ok: true, json: () => Promise.resolve({ status: 200, items: people }) });
      }));
      runScript(dom, fetchMock);

      dom.root.setAttribute('data-spouse-id', '');
      dom.root.emit('spouse-picker:reset');
      release();
      await flush();

      expect(dom.fieldset.hidden).toBe(true);
      expect(dom.options.children).toHaveLength(0);
    });
  });
});
