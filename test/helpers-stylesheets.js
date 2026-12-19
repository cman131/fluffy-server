const fs = require('fs');
const path = require('path');

const STYLES_DIR = path.join(__dirname, '..', 'public', 'stylesheets');
const SHARED_FILES = ['tokens.css', 'base.css', 'components.css'];

function readStylesheet(name) {
  return fs.readFileSync(path.join(STYLES_DIR, name), 'utf8');
}

function readSharedStyles() {
  return SHARED_FILES.map(readStylesheet).join('\n');
}

module.exports = { STYLES_DIR, SHARED_FILES, readStylesheet, readSharedStyles };
