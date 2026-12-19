const { buildSiteUrl } = require('./site-url');

function manageUrl(baseUrl, eventCode) {
  return buildSiteUrl(baseUrl, '/manage', { code: eventCode });
}

function buildReplyNote(baseUrl, eventCode) {
  return 'Do not reply to this email. Instead use the site to send a message back: ' +
    manageUrl(baseUrl, eventCode);
}

function buildReceivedNote(baseUrl, eventCode) {
  return 'And make sure you report it as received on the site once you have it: ' +
    manageUrl(baseUrl, eventCode);
}

module.exports = {
  buildReplyNote,
  buildReceivedNote
};
