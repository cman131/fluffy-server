const {
  normalizeBaseUrl,
  resolveSiteBaseUrl,
  assertSiteBaseUrl,
  buildSiteUrl
} = require('../../services/site-url');

describe('normalizeBaseUrl', () => {
  it('strips trailing slashes', () => {
    expect(normalizeBaseUrl('https://santa.example.com/')).toBe('https://santa.example.com');
    expect(normalizeBaseUrl('https://santa.example.com//')).toBe('https://santa.example.com');
  });

  it('trims whitespace', () => {
    expect(normalizeBaseUrl('  https://santa.example.com  ')).toBe('https://santa.example.com');
  });

  it('returns undefined when the value is missing or blank', () => {
    expect(normalizeBaseUrl(undefined)).toBeUndefined();
    expect(normalizeBaseUrl('   ')).toBeUndefined();
    expect(normalizeBaseUrl(42)).toBeUndefined();
  });
});

describe('resolveSiteBaseUrl', () => {
  it('returns the normalized config.siteBaseUrl', () => {
    expect(resolveSiteBaseUrl({ config: { siteBaseUrl: 'https://config.example.com/' } }))
      .toBe('https://config.example.com');
  });

  it('returns undefined when it is not set', () => {
    expect(resolveSiteBaseUrl({ config: {} })).toBeUndefined();
  });
});

describe('assertSiteBaseUrl', () => {
  it('throws in production when the base url is missing', () => {
    expect(() => assertSiteBaseUrl({ config: {}, env: { NODE_ENV: 'production' } }))
      .toThrow(/SITE_BASE_URL/);
  });

  it('does not throw in production when configured', () => {
    expect(assertSiteBaseUrl({
      config: { siteBaseUrl: 'https://santa.example.com' },
      env: { NODE_ENV: 'production' }
    })).toBe('https://santa.example.com');
  });

  it('does not throw outside production when missing', () => {
    expect(assertSiteBaseUrl({ config: {}, env: {} })).toBeUndefined();
  });
});

describe('buildSiteUrl', () => {
  it('joins the base url and path', () => {
    expect(buildSiteUrl('https://santa.example.com', '/manage'))
      .toBe('https://santa.example.com/manage');
  });

  it('does not double the slash when the base has a trailing slash', () => {
    expect(buildSiteUrl('https://santa.example.com/', '/manage'))
      .toBe('https://santa.example.com/manage');
  });

  it('adds a missing leading slash to the path', () => {
    expect(buildSiteUrl('https://santa.example.com', 'manage'))
      .toBe('https://santa.example.com/manage');
  });

  it('url-encodes query params', () => {
    expect(buildSiteUrl('https://santa.example.com', '/manage', { code: 'A B&c=1' }))
      .toBe('https://santa.example.com/manage?code=A%20B%26c%3D1');
  });

  it('omits the query string when there are no params', () => {
    expect(buildSiteUrl('https://santa.example.com', '/manage', {}))
      .toBe('https://santa.example.com/manage');
  });

  it('throws when the base url is not configured', () => {
    expect(() => buildSiteUrl(undefined, '/manage')).toThrow(/SITE_BASE_URL/);
  });
});
