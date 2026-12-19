const MISSING_MESSAGE = 'siteBaseUrl is not configured. Set siteBaseUrl in config.js or ' +
  'FLUFFY_SITE_BASE_URL in the environment (e.g. https://santa.example.com).';

function normalizeBaseUrl(value) {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim().replace(/\/+$/, '');
  return trimmed === '' ? undefined : trimmed;
}

// config is the object returned by services/app-config loadConfig(), which already
// applies the FLUFFY_SITE_BASE_URL environment override.
function resolveSiteBaseUrl({ config = {} } = {}) {
  return normalizeBaseUrl(config.siteBaseUrl);
}

function assertSiteBaseUrl({ config = {}, env = process.env } = {}) {
  const baseUrl = resolveSiteBaseUrl({ config });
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
  normalizeBaseUrl,
  resolveSiteBaseUrl,
  assertSiteBaseUrl,
  buildSiteUrl
};
