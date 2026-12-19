const ENV_KEYS = {
  url: 'MONGODB_URI',
  siteBaseUrl: 'SITE_BASE_URL',
  smtpHost: 'SMTP_HOST',
  smtpPort: 'SMTP_PORT',
  smtpSecure: 'SMTP_SECURE',
  smtpUser: 'SMTP_USER',
  smtpPass: 'SMTP_PASS',
  smtpFrom: 'SMTP_FROM',
  smtpRejectUnauthorized: 'SMTP_REJECT_UNAUTHORIZED'
};

function stripTrailingSlash(value) {
  return typeof value === 'string' ? value.replace(/\/+$/, '') : value;
}

function toPort(value) {
  const port = parseInt(value, 10);
  return Number.isInteger(port) && port > 0 ? port : undefined;
}

/**
 * Accepts a boolean or the strings 'true' / 'false'; anything else uses the fallback.
 */
function toBoolean(value, fallback) {
  if (typeof value === 'boolean') {
    return value;
  }
  const text = String(value).trim().toLowerCase();
  if (text === 'true') {
    return true;
  }
  if (text === 'false') {
    return false;
  }
  return fallback;
}

/**
 * Builds the app config from environment variables. bin/www loads .env into
 * process.env first, so a .env file and real environment variables both work.
 *
 * @param {{env?: object}} [options] env override for tests (defaults to process.env)
 * @returns {{url?: string, siteBaseUrl?: string, smtpHost?: string, smtpPort?: number,
 *   smtpSecure: boolean, smtpUser?: string, smtpPass?: string, smtpFrom?: string,
 *   smtpRejectUnauthorized: boolean}}
 */
function loadConfig(options = {}) {
  const env = options.env || process.env;

  const config = {};
  Object.keys(ENV_KEYS).forEach((key) => {
    const value = env[ENV_KEYS[key]];
    config[key] = value ? value : undefined;
  });
  config.siteBaseUrl = stripTrailingSlash(config.siteBaseUrl);
  config.smtpPort = toPort(config.smtpPort);
  config.smtpSecure = toBoolean(config.smtpSecure, false);
  config.smtpRejectUnauthorized = toBoolean(config.smtpRejectUnauthorized, true);
  return config;
}

module.exports = { loadConfig, ENV_KEYS };
