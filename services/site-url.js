const ENV_VAR = 'FLUFFY_SITE_BASE_URL';
const MISSING_MESSAGE = 'siteBaseUrl is not configured. Set siteBaseUrl in config.js or ' +
  ENV_VAR + ' in the environment (e.g. https://santa.example.com).';

function normalizeBaseUrl(value) {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim().replace(/\/+$/, '');
  return trimmed === '' ? undefined : trimmed;
}

function resolveSiteBaseUrl({ config = {}, env = process.env } = {}) {
  return normalizeBaseUrl(env[ENV_VAR]) || normalizeBaseUrl(config.siteBaseUrl);
}

function assertSiteBaseUrl({ config = {}, env = process.env } = {}) {
  const baseUrl = resolveSiteBaseUrl({ config, env });
  if (!baseUrl && env.NODE_ENV === 'production') {
    throw new Error(MISSING_MESSAGE);
  }
  return baseUrl;
}

function buildQueryString(params) {
  const pairs = Object.keys(params).map((key) => {
    return encodeURIComponent(key) + '=' + encodeURIComponent(params[key]);
  });
  return pairs.length > 0 ? '?' + pairs.join('&') : '';
}

function buildSiteUrl(baseUrl, path, params = {}) {
  const base = normalizeBaseUrl(baseUrl);
  if (!base) {
    throw new Error(MISSING_MESSAGE);
  }
  const normalizedPath = path.charAt(0) === '/' ? path : '/' + path;
  return base + normalizedPath + buildQueryString(params);
}

module.exports = {
  ENV_VAR,
  normalizeBaseUrl,
  resolveSiteBaseUrl,
  assertSiteBaseUrl,
  buildSiteUrl
};
