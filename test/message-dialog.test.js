const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SCRIPT_PATH = path.join(__dirname, '..', 'public', 'javascripts', 'message-dialog.js');
const SANTA_ID = 'message-santa-dialog';
const PARTICIPANT_ID = 'message-participant-dialog';

// ---- Minimal fake DOM so the script can run under Jest's node environment ----

class FakeNode {
  constructor() {
    this.attributes = {};
    this.listeners = {};
    this.value = '';
    this.textContent = '';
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

  click() {
    const event = { preventDefaultCalled: false, preventDefault() { this.preventDefaultCalled = true; } };
    (this.listeners.click || []).forEach((fn) => fn(event));
    return event;
  }
}

function buildDialog({ showModal = true, fieldNames }) {
  const fields = {};
  fieldNames.forEach((name) => {
    fields[name] = new FakeNode();
  });
  const failure = new FakeNode();
  failure.textContent = 'Old failure';
  const recipientLabel = new FakeNode();
  recipientLabel.textContent = 'Old recipient';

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
    if (selector === '[data-message-failure]') {
      return failure;
    }
    return selector === '[data-message-recipient]' ? recipientLabel : null;
  };
  return { dialog, fields, failure, recipientLabel };
}

function buildDom(options = {}) {
  const santa = buildDialog({ showModal: options.showModal !== false, fieldNames: ['email', 'messagebody', 'code'] });
  const participant = buildDialog({ showModal: options.showModal !== false, fieldNames: ['recipient', 'messagebody', 'code'] });
  santa.fields.email.value = 'kept@x.com';
  santa.fields.messagebody.value = 'old santa text';
  participant.fields.messagebody.value = 'old text';
  participant.fields.recipient.value = 'Old Person';
  participant.fields.code.value = 'ABC';

  const trigger = (attrs) => {
    const node = new FakeNode();
    Object.keys(attrs).forEach((key) => node.setAttribute(key, attrs[key]));
    return node;
  };
  const santaTrigger = trigger({});
  const participantTriggers = [trigger({ 'data-recipient': 'Pat Doe' }), trigger({ 'data-recipient': 'Sam Roe' })];

  const dialogs = {};
  dialogs[SANTA_ID] = santa.dialog;
  dialogs[PARTICIPANT_ID] = participant.dialog;
  const triggers = {};
  triggers[SANTA_ID] = [santaTrigger];
  triggers[PARTICIPANT_ID] = participantTriggers;

  const document = {
    getElementById: (id) => dialogs[id] || null,
    querySelectorAll: (selector) => {
      const match = selector.match(/^\[data-dialog-open="([\w-]+)"\]$/);
      return match ? triggers[match[1]] || [] : [];
    }
  };
  return { document, santa, participant, santaTrigger, participantTriggers };
}

function runScript(dom) {
  const sandbox = { document: dom.document };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(SCRIPT_PATH, 'utf8'), sandbox);
}

describe('message-dialog.js source', () => {
  const source = fs.readFileSync(SCRIPT_PATH, 'utf8');

  it('is wrapped in an IIFE and uses no alert dialogs', () => {
    expect(source.trim()).toMatch(/^\(function \(\) \{/);
    expect(source.trim()).toMatch(/\}\)\(\);$/);
    expect(source).not.toMatch(/\balert\(/);
  });
});

describe('message-dialog.js behavior', () => {
  it('points the participant dialog at the clicked person and stops the link navigating', () => {
    const dom = buildDom();
    runScript(dom);
    const event = dom.participantTriggers[0].click();
    expect(event.preventDefaultCalled).toBe(true);
    expect(dom.participant.fields.recipient.value).toBe('Pat Doe');
    expect(dom.participant.recipientLabel.textContent).toBe('Pat Doe');
  });

  it('replaces the previous recipient and starts with an empty message', () => {
    const dom = buildDom();
    runScript(dom);
    dom.participantTriggers[0].click();
    dom.participantTriggers[1].click();
    expect(dom.participant.fields.recipient.value).toBe('Sam Roe');
    expect(dom.participant.recipientLabel.textContent).toBe('Sam Roe');
    expect(dom.participant.fields.messagebody.value).toBe('');
  });

  it('removes a failure banner left by an earlier failed send', () => {
    const dom = buildDom();
    runScript(dom);
    dom.participantTriggers[0].click();
    dom.santaTrigger.click();
    expect(dom.participant.failure.textContent).toBe('');
    expect(dom.santa.failure.textContent).toBe('');
  });

  it('opens the Santa dialog without navigating and clears its message but keeps the email', () => {
    const dom = buildDom();
    runScript(dom);
    const event = dom.santaTrigger.click();
    expect(event.preventDefaultCalled).toBe(true);
    expect(dom.santa.fields.messagebody.value).toBe('');
    expect(dom.santa.fields.email.value).toBe('kept@x.com');
  });

  it('never changes the hidden event code', () => {
    const dom = buildDom();
    runScript(dom);
    dom.participantTriggers[0].click();
    expect(dom.participant.fields.code.value).toBe('ABC');
  });

  it('leaves the links alone when a dialog is not on the page', () => {
    const dom = buildDom();
    dom.document.getElementById = () => null;
    runScript(dom);
    expect(dom.santaTrigger.click().preventDefaultCalled).toBe(false);
    expect(dom.participantTriggers[0].click().preventDefaultCalled).toBe(false);
  });

  it('leaves the links as plain links when the browser has no dialog support', () => {
    const dom = buildDom({ showModal: false });
    runScript(dom);
    expect(dom.santaTrigger.click().preventDefaultCalled).toBe(false);
    const event = dom.participantTriggers[0].click();
    expect(event.preventDefaultCalled).toBe(false);
    expect(dom.participant.fields.recipient.value).toBe('Old Person');
  });
});
