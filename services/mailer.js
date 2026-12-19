const DEFAULT_SMTP_HOST = 'smtp.gmail.com';

// emailjs 6.x is ESM-only, so it has to be loaded with a dynamic import from CommonJS.
function loadEmailjs() {
  return import('emailjs');
}

function toRecipient(person) {
  return person.name + ' <' + person.email + '>';
}

function buildMessage(config, { text, subject, to }) {
  return {
    text: text,
    from: 'Fluffy-Server <' + config.email + '>',
    to: toRecipient(to),
    subject: subject
  };
}

/**
 * Sends each message over a single SMTP connection and always closes it.
 * A failure for one message is logged and does not stop the rest.
 *
 * @param {{email: string, epass: string, smtpHost?: string}} config SMTP credentials
 * @param {Array<{text: string, subject: string, to: {name: string, email: string}}>} messages
 * @param {{loadEmailjs?: Function}} [options] override the emailjs loader (tests)
 * @returns {Promise<{sent: number, failed: number}>}
 */
async function sendMails(config, messages, options = {}) {
  const load = options.loadEmailjs || loadEmailjs;
  const { SMTPClient } = await load();
  const client = new SMTPClient({
    user: config.email,
    password: config.epass,
    host: config.smtpHost || DEFAULT_SMTP_HOST,
    ssl: true
  });

  const result = { sent: 0, failed: 0 };
  try {
    for (const message of messages) {
      try {
        await client.sendAsync(buildMessage(config, message));
        result.sent += 1;
        console.log('email sent to ' + message.to.email);
      } catch (err) {
        result.failed += 1;
        console.log('email to ' + message.to.email + ' failed: ' + (err && err.message ? err.message : err));
      }
    }
  } finally {
    client.close();
  }
  return result;
}

module.exports = { sendMails, buildMessage };
