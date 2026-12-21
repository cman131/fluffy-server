const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SCRIPT_PATH = path.join(__dirname, '..', 'public', 'javascripts', 'edit-participant-dialog.js');

// ---- Minimal fake DOM so the script can run under Jest's node environment ----

class FakeNode {
  constructor() {
    this.attributes = {};
    this.listeners = {};
    this.value = '';
    this.textContent = '';
    this.dispatched = [];
  }

  setAttribute(name, value) {
    this.attributes[name] = String(value);
  }

  getAttribute(name) {
    return Object.prototype.hasOwnProperty.call(this.attributes, name) ? this.attributes[name] : null;
  }

  addEventListener(type, fn) {
    (this.listeners[type] = this.listeners[type] || []).push(fn);
  }

  dispatchEvent(event) {
    this.dispatched.push(event.type);
  }

  click() {
    const event = { preventDefaultCalled: false, preventDefault() { this.preventDefaultCalled = true; } };
    (this.listeners.click || []).forEach((fn) => fn(event));
    return event;
  }
}

function buildDom({ showModal = true } = {}) {
  const fields = {};
  ['participant_id', 'name', 'email', 'address', 'interests'].forEach((name) => {
    fields[name] = new FakeNode();
  });
  fields.name.value = 'previous';
  fields.email.value = 'old@x.com';

  const failure = new FakeNode();
  failure.textContent = 'Old failure';
  const picker = new FakeNode();
  const form = new FakeNode();
  form.querySelector = (selector) => {
    const match = selector.match(/^\[name="(\w+)"\]$/);
    return match ? fields[match[1]] || null : null;
  };

  const dialog = new FakeNode();
  if (showModal) {
    dialog.showModal = () => {};
  }
  dialog.querySelector = (selector) => {
    if (selector === 'form') {
      return form;
    }
    if (selector === '[data-edit-participant-failure]') {
      return failure;
    }
    return selector === '.spouse-picker' ? picker : null;
  };

  const trigger = (attrs) => {
    const node = new FakeNode();
    Object.keys(attrs).forEach((key) => node.setAttribute(key, attrs[key]));
    return node;
  };
  const triggers = [
    trigger({
      'data-participant-id': 'p1',
      'data-participant-name': 'Pat Doe',
      'data-participant-spouse': 's1',
      'data-participant-address': '1 Main St',
      'data-participant-interests': 'knitting'
    }),
    trigger({ 'data-participant-id': 'p2', 'data-participant-name': 'Sam Roe' })
  ];

  const document = {
    getElementById: (id) => (id === 'edit-participant-dialog' ? dialog : null),
    querySelectorAll: (selector) => (selector === '[data-dialog-open="edit-participant-dialog"]' ? triggers : [])
  };
  return { document, dialog, fields, failure, picker, triggers };
}

function runScript(dom) {
  class CustomEvent {
    constructor(type) {
      this.type = type;
    }
  }
  const sandbox = { document: dom.document, CustomEvent };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(SCRIPT_PATH, 'utf8'), sandbox);
}

describe('edit-participant-dialog.js source', () => {
  const source = fs.readFileSync(SCRIPT_PATH, 'utf8');

  it('is wrapped in an IIFE and uses no alert dialogs', () => {
    expect(source.trim()).toMatch(/^\(function \(\) \{/);
    expect(source.trim()).toMatch(/\}\)\(\);$/);
    expect(source).not.toMatch(/\balert\(/);
  });
});

describe('edit-participant-dialog.js behavior', () => {
  it('fills the form from the clicked Update link and stops the link navigating', () => {
    const dom = buildDom();
    runScript(dom);
    const event = dom.triggers[0].click();
    expect(event.preventDefaultCalled).toBe(true);
    expect(dom.fields.participant_id.value).toBe('p1');
    expect(dom.fields.name.value).toBe('Pat Doe');
    expect(dom.fields.address.value).toBe('1 Main St');
    expect(dom.fields.interests.value).toBe('knitting');
  });

  it('clears the email so the participant confirms who they are each time', () => {
    const dom = buildDom();
    runScript(dom);
    dom.triggers[0].click();
    expect(dom.fields.email.value).toBe('');
  });

  it('replaces the previous participant\'s values, including blanks', () => {
    const dom = buildDom();
    runScript(dom);
    dom.triggers[0].click();
    dom.triggers[1].click();
    expect(dom.fields.participant_id.value).toBe('p2');
    expect(dom.fields.name.value).toBe('Sam Roe');
    expect(dom.fields.address.value).toBe('');
    expect(dom.fields.interests.value).toBe('');
  });

  it('removes a failure banner left by an earlier failed save', () => {
    const dom = buildDom();
    runScript(dom);
    dom.triggers[0].click();
    expect(dom.failure.textContent).toBe('');
  });

  it('points the spouse picker at the participant and tells it to reset', () => {
    const dom = buildDom();
    runScript(dom);
    dom.triggers[0].click();
    expect(dom.picker.getAttribute('data-participant-id')).toBe('p1');
    expect(dom.picker.getAttribute('data-spouse-id')).toBe('s1');
    expect(dom.picker.dispatched).toEqual(['spouse-picker:reset']);

    dom.triggers[1].click();
    expect(dom.picker.getAttribute('data-spouse-id')).toBe('');
    expect(dom.picker.dispatched).toHaveLength(2);
  });

  it('leaves the links alone when the dialog is not on the page', () => {
    const dom = buildDom();
    dom.document.getElementById = () => null;
    runScript(dom);
    const event = dom.triggers[0].click();
    expect(event.preventDefaultCalled).toBe(false);
  });

  it('leaves the links as plain links when the browser has no dialog support', () => {
    const dom = buildDom({ showModal: false });
    runScript(dom);
    const event = dom.triggers[0].click();
    expect(event.preventDefaultCalled).toBe(false);
    expect(dom.fields.name.value).toBe('previous');
  });
});
