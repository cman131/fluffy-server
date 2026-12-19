const nodemailer = require('nodemailer');

const SENDER_NAME = 'Fluffy-Server';

/**
 * Builds an SMTP transport from the app config, or returns null when SMTP is not
 * configured (no host or port).
 */
function createTransporter(config) {
  if (!config.smtpHost || !config.smtpPort) {
    return null;
  }

  const options = {
    host: config.smtpHost,
    port: config.smtpPort,
    secure: config.smtpSecure === true,
    auth: {
      user: config.smtpUser,
      pass: config.smtpPass
    }
  };
  if (config.smtpRejectUnauthorized === false) {
    options.tls = { rejectUnauthorized: false };
  }
  return nodemailer.createTransport(options);
}

function formatSender(config) {
  const address = config.smtpFrom || config.smtpUser;
  if (!address) {
    return undefined;
  }
  return address.includes('<') ? address : SENDER_NAME + ' <' + address + '>';
}

function toRecipient(person) {
  return person.name + ' <' + person.email + '>';
}

function buildMessage(config, { text, subject, to }) {
  return {
    text: text,
    from: formatSender(config),
    to: toRecipient(to),
    subject: subject
  };
}

function errorMessage(err) {
  return err && err.message ? err.message : err;
}

function logInsteadOfSending(messages) {
  messages.forEach((message) => {
    console.log('SMTP not configured; email not sent to ' + message.to.email + ' (subject: ' + message.subject + ')');
  });
  return { sent: messages.length, failed: 0 };
}

/**
 * Sends each message over a single SMTP transport and always closes it.
 * A failure for one message is logged and does not stop the rest. When SMTP is
 * not configured the messages are logged (recipient and subject only) and counted
 * as sent, so local development works without a mail server.
 *
 * @param {object} config app config from loadConfig (smtpHost, smtpPort, smtpSecure,
 *   smtpUser, smtpPass, smtpFrom, smtpRejectUnauthorized)
 * @param {Array<{text: string, subject: string, to: {name: string, email: string}}>} messages
 * @returns {Promise<{sent: number, failed: number}>}
 */
async function sendMails(config, messages) {
  const transporter = createTransporter(config);
  if (!transporter) {
    return logInsteadOfSending(messages);
  }

  const result = { sent: 0, failed: 0 };
  try {
    for (const message of messages) {
      try {
        await transporter.sendMail(buildMessage(config, message));
        result.sent += 1;
        console.log('email sent to ' + message.to.email);
      } catch (err) {
        result.failed += 1;
        console.log('email to ' + message.to.email + ' failed: ' + errorMessage(err));
      }
    }
  } finally {
    transporter.close();
  }
  return result;
}

module.exports = { sendMails, buildMessage, createTransporter };
