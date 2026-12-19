const ENV_KEYS = {
  url: 'FLUFFY_MONGO_URL',
  siteBaseUrl: 'FLUFFY_SITE_BASE_URL',
  smtpHost: 'FLUFFY_SMTP_HOST',
  smtpPort: 'FLUFFY_SMTP_PORT',
  smtpSecure: 'FLUFFY_SMTP_SECURE',
  smtpUser: 'FLUFFY_SMTP_USER',
  smtpPass: 'FLUFFY_SMTP_PASS',
  smtpFrom: 'FLUFFY_SMTP_FROM',
  smtpRejectUnauthorized: 'FLUFFY_SMTP_REJECT_UNAUTHORIZED'
};

/**
 * Loads the git-ignored config.js used for local development.
 * Returns undefined when the file does not exist; any other error propagates.
 */
function loadConfigFile() {
  try {
    return require('../config');
  } catch (err) {
    if (err.code === 'MODULE_NOT_FOUND' && /config/.test(err.message)) {
      return undefined;
    }
    throw err;
  }
}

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
 * Builds the app config. Environment variables win; config.js is the fallback.
 *
 * @param {{env?: object, loadFile?: Function}} [options] overrides for tests
 * @returns {{url?: string, siteBaseUrl?: string, smtpHost?: string, smtpPort?: number,
 *   smtpSecure: boolean, smtpUser?: string, smtpPass?: string, smtpFrom?: string,
 *   smtpRejectUnauthorized: boolean}}
 */
function loadConfig(options = {}) {
  const env = options.env || process.env;
  const load = options.loadFile || loadConfigFile;
  const fileConfig = load() || {};

  const config = {};
  Object.keys(ENV_KEYS).forEach((key) => {
    const fromEnv = env[ENV_KEYS[key]];
    config[key] = fromEnv ? fromEnv : fileConfig[key];
  });
  config.siteBaseUrl = stripTrailingSlash(config.siteBaseUrl);
  config.smtpPort = toPort(config.smtpPort);
  config.smtpSecure = toBoolean(config.smtpSecure, false);
  config.smtpRejectUnauthorized = toBoolean(config.smtpRejectUnauthorized, true);
  return config;
}

module.exports = { loadConfig, ENV_KEYS };
