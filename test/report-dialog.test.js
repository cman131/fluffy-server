const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SCRIPT_PATH = path.join(__dirname, '..', 'public', 'javascripts', 'report-dialog.js');
const SHIPPING_ID = 'report-shipping-dialog';
const RECEIVED_ID = 'report-received-dialog';

// ---- Minimal fake DOM so the script can run under Jest's node environment ----

class FakeNode {
  constructor() {
    this.listeners = {};
    this.textContent = '';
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

function buildDialog({ showModal }) {
  const failure = new FakeNode();
  failure.textContent = 'Old failure';
  const dialog = new FakeNode();
  if (showModal) {
    dialog.showModal = () => {};
  }
  dialog.querySelector = (selector) => (selector === '[data-report-failure]' ? failure : null);
  return { dialog, failure, trigger: new FakeNode() };
}

function buildDom(options = {}) {
  const showModal = options.showModal !== false;
  const shipping = buildDialog({ showModal });
  const received = buildDialog({ showModal });
  const dialogs = { [SHIPPING_ID]: shipping.dialog, [RECEIVED_ID]: received.dialog };
  const triggers = { [SHIPPING_ID]: [shipping.trigger], [RECEIVED_ID]: [received.trigger] };
  const document = {
    getElementById: (id) => dialogs[id] || null,
    querySelectorAll: (selector) => {
      const match = selector.match(/^\[data-dialog-open="([\w-]+)"\]$/);
      return match ? triggers[match[1]] || [] : [];
    }
  };
  return { document, shipping, received };
}

function runScript(dom) {
  const sandbox = { document: dom.document };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(SCRIPT_PATH, 'utf8'), sandbox);
}

describe('report-dialog.js source', () => {
  const source = fs.readFileSync(SCRIPT_PATH, 'utf8');

  it('is wrapped in an IIFE and uses no alert dialogs', () => {
    expect(source.trim()).toMatch(/^\(function \(\) \{/);
    expect(source.trim()).toMatch(/\}\)\(\);$/);
    expect(source).not.toMatch(/\balert\(/);
  });
});

describe('report-dialog.js behavior', () => {
  it.each([
    ['shipping', 'shipping'],
    ['received', 'received']
  ])('opens the %s dialog without navigating and removes an old failure banner', (name, key) => {
    const dom = buildDom();
    runScript(dom);
    const event = dom[key].trigger.click();
    expect(event.preventDefaultCalled).toBe(true);
    expect(dom[key].failure.textContent).toBe('');
  });

  it('only clears the banner of the dialog that was opened', () => {
    const dom = buildDom();
    runScript(dom);
    dom.shipping.trigger.click();
    expect(dom.received.failure.textContent).toBe('Old failure');
  });

  it('leaves the links alone when a dialog is not on the page', () => {
    const dom = buildDom();
    dom.document.getElementById = () => null;
    runScript(dom);
    expect(dom.shipping.trigger.click().preventDefaultCalled).toBe(false);
    expect(dom.received.trigger.click().preventDefaultCalled).toBe(false);
  });

  it('leaves the links as plain links when the browser has no dialog support', () => {
    const dom = buildDom({ showModal: false });
    runScript(dom);
    expect(dom.shipping.trigger.click().preventDefaultCalled).toBe(false);
    expect(dom.received.trigger.click().preventDefaultCalled).toBe(false);
    expect(dom.shipping.failure.textContent).toBe('Old failure');
  });
});
