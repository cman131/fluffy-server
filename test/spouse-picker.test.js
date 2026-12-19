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

  it.each(views)('wraps the choices in a fieldset with a legend in %s', (view, locals) => {
    const html = render(view, locals);
    expect(html).toMatch(/<fieldset[^>]*id="spouse-selection"[^>]*>\s*<legend>Who shouldn(&#39;|')t you be matched with\?<\/legend>/);
  });

  it.each(views)('explains the restriction without mentioning spouses in %s', (view, locals) => {
    const html = render(view, locals);
    expect(html).toMatch(/Pick one person you shouldn(&#39;|')t be assigned to or from\./);
    expect(html).toMatch(/Don(&#39;|')t match me with someone/);
    expect(html).not.toMatch(/spouse restriction/i);
  });

  it.each(views)('shows the status message right after the button in %s', (view, locals) => {
    const html = render(view, locals);
    expect(html).toMatch(/id="lock-code-button"[^>]*>[^<]*<\/button><p[^>]*id="spouse-status"/);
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
    this.checked = false;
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

function buildDom({ participantId, spouseId, code }) {
  const document = { activeElement: null };
  document.createElement = (tag) => new FakeElement(tag, document);
  document.createTextNode = (text) => {
    const node = new FakeElement('#text', document);
    node.textContent = text;
    return node;
  };

  const ids = {};
  const make = (id, tag) => {
    const el = new FakeElement(tag || 'div', document);
    ids[id] = el;
    return el;
  };

  const root = make('root');
  if (participantId) {
    root.setAttribute('data-participant-id', participantId);
  }
  if (spouseId) {
    root.setAttribute('data-spouse-id', spouseId);
  }
  const codeEl = make('code', 'input');
  codeEl.value = code === undefined ? 'abc 1' : code;
  const button = make('lock-code-button', 'button');
  const status = make('spouse-status', 'p');
  const fieldset = make('spouse-selection', 'fieldset');
  fieldset.hidden = true;
  const options = make('spouse-options');
  fieldset.appendChild(options);

  document.querySelector = (selector) => {
    if (selector === '.spouse-picker') {
      return root;
    }
    return ids[selector.replace('#', '')] || null;
  };

  return { document, root, codeEl, button, status, fieldset, options };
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
    dom.document.querySelector = () => null;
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

  it('lists participants with a No one option without locking the code', async () => {
    const dom = buildDom({});
    runScript(dom, jest.fn(() => okResponse(people)));
    dom.button.click();
    await flush();
    expect(dom.codeEl.getAttribute('readonly')).toBeNull();
    expect(dom.fieldset.hidden).toBe(false);
    expect(dom.status.textContent).toBe('');
    const radios = dom.options.findAll((el) => el.type === 'radio');
    expect(radios.map((r) => r.value)).toEqual(['', 'a', 'b']);
    expect(radios[0].checked).toBe(true);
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
    expect(dom.options.findAll((el) => el.type === 'radio')).toHaveLength(3);
  });

  it('loads automatically for an existing spouse, preselects them and excludes the participant', async () => {
    const dom = buildDom({ participantId: 'a', spouseId: 'b', code: 'ABC' });
    const fetchMock = jest.fn(() => okResponse(people));
    runScript(dom, fetchMock);
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const radios = dom.options.findAll((el) => el.type === 'radio');
    expect(radios.map((r) => r.value)).toEqual(['', 'b']);
    expect(radios.find((r) => r.checked).value).toBe('b');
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

  it('labels every radio with its participant name', async () => {
    const dom = buildDom({});
    runScript(dom, jest.fn(() => okResponse(people)));
    dom.button.click();
    await flush();
    const labels = dom.options.findAll((el) => el.tagName === 'label');
    expect(labels.map((l) => l.textContent)).toEqual(['No one', 'Ann', 'Bob']);
  });
});
