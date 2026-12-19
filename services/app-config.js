const ENV_KEYS = {
  email: 'FLUFFY_EMAIL',
  epass: 'FLUFFY_EMAIL_PASSWORD',
  url: 'FLUFFY_MONGO_URL',
  siteBaseUrl: 'FLUFFY_SITE_BASE_URL',
  smtpHost: 'FLUFFY_SMTP_HOST'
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

/**
 * Builds the app config. Environment variables win; config.js is the fallback.
 *
 * @param {{env?: object, loadFile?: Function}} [options] overrides for tests
 * @returns {{email?: string, epass?: string, url?: string, siteBaseUrl?: string, smtpHost?: string}}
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
  return config;
}

module.exports = { loadConfig, ENV_KEYS };
