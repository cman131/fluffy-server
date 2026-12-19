const { loadConfig } = require('../../services/app-config');

const FILE_CONFIG = {
  url: 'mongodb://file',
  siteBaseUrl: 'https://file.example.com',
  smtpHost: 'smtp.file.example.com',
  smtpPort: 587,
  smtpSecure: false,
  smtpUser: 'file@example.com',
  smtpPass: 'file-pass',
  smtpFrom: 'noreply@file.example.com',
  smtpRejectUnauthorized: true
};

describe('loadConfig', () => {
  it('reads every key from the environment when set, coercing types', () => {
    const env = {
      FLUFFY_MONGO_URL: 'mongodb://env',
      FLUFFY_SITE_BASE_URL: 'https://env.example.com',
      FLUFFY_SMTP_HOST: 'smtp.env.example.com',
      FLUFFY_SMTP_PORT: '465',
      FLUFFY_SMTP_SECURE: 'true',
      FLUFFY_SMTP_USER: 'env@example.com',
      FLUFFY_SMTP_PASS: 'env-pass',
      FLUFFY_SMTP_FROM: 'noreply@env.example.com',
      FLUFFY_SMTP_REJECT_UNAUTHORIZED: 'false'
    };

    const config = loadConfig({ env, loadFile: () => FILE_CONFIG });

    expect(config).toEqual({
      url: 'mongodb://env',
      siteBaseUrl: 'https://env.example.com',
      smtpHost: 'smtp.env.example.com',
      smtpPort: 465,
      smtpSecure: true,
      smtpUser: 'env@example.com',
      smtpPass: 'env-pass',
      smtpFrom: 'noreply@env.example.com',
      smtpRejectUnauthorized: false
    });
  });

  it('falls back to the config file for keys missing from the environment', () => {
    const env = { FLUFFY_MONGO_URL: 'mongodb://env' };

    const config = loadConfig({ env, loadFile: () => FILE_CONFIG });

    expect(config.url).toBe('mongodb://env');
    expect(config.siteBaseUrl).toBe('https://file.example.com');
    expect(config.smtpHost).toBe('smtp.file.example.com');
    expect(config.smtpPort).toBe(587);
    expect(config.smtpUser).toBe('file@example.com');
    expect(config.smtpPass).toBe('file-pass');
    expect(config.smtpFrom).toBe('noreply@file.example.com');
  });

  it('ignores empty environment values', () => {
    const config = loadConfig({
      env: { FLUFFY_SMTP_USER: '' },
      loadFile: () => FILE_CONFIG
    });

    expect(config.smtpUser).toBe('file@example.com');
  });

  it('works from the environment alone when there is no config file', () => {
    const config = loadConfig({
      env: { FLUFFY_MONGO_URL: 'mongodb://env' },
      loadFile: () => undefined
    });

    expect(config.url).toBe('mongodb://env');
    expect(config.smtpUser).toBeUndefined();
    expect(config.smtpHost).toBeUndefined();
  });

  it('strips a trailing slash from the site base URL', () => {
    const config = loadConfig({
      env: { FLUFFY_SITE_BASE_URL: 'https://env.example.com/' },
      loadFile: () => undefined
    });

    expect(config.siteBaseUrl).toBe('https://env.example.com');
  });

  it('does not swallow errors other than a missing config file', () => {
    const loadFile = () => {
      throw new SyntaxError('bad config');
    };

    expect(() => loadConfig({ env: {}, loadFile })).toThrow('bad config');
  });

  describe('type coercion', () => {
    it('defaults smtpSecure to false and smtpRejectUnauthorized to true', () => {
      const config = loadConfig({ env: {}, loadFile: () => undefined });

      expect(config.smtpSecure).toBe(false);
      expect(config.smtpRejectUnauthorized).toBe(true);
    });

    it('respects a boolean false from the config file', () => {
      const config = loadConfig({
        env: {},
        loadFile: () => ({ smtpRejectUnauthorized: false, smtpSecure: false })
      });

      expect(config.smtpRejectUnauthorized).toBe(false);
      expect(config.smtpSecure).toBe(false);
    });

    it('lets the string "false" in the environment override a true file value', () => {
      const config = loadConfig({
        env: { FLUFFY_SMTP_REJECT_UNAUTHORIZED: 'false', FLUFFY_SMTP_SECURE: 'false' },
        loadFile: () => ({ smtpRejectUnauthorized: true, smtpSecure: true })
      });

      expect(config.smtpRejectUnauthorized).toBe(false);
      expect(config.smtpSecure).toBe(false);
    });

    it('keeps TLS verification on for an unrecognised value', () => {
      const config = loadConfig({
        env: { FLUFFY_SMTP_REJECT_UNAUTHORIZED: 'nope' },
        loadFile: () => undefined
      });

      expect(config.smtpRejectUnauthorized).toBe(true);
    });

    it('parses the port to an integer and drops invalid ports', () => {
      expect(loadConfig({ env: { FLUFFY_SMTP_PORT: '2525' }, loadFile: () => undefined }).smtpPort).toBe(2525);
      expect(loadConfig({ env: { FLUFFY_SMTP_PORT: 'abc' }, loadFile: () => undefined }).smtpPort).toBeUndefined();
      expect(loadConfig({ env: { FLUFFY_SMTP_PORT: '0' }, loadFile: () => undefined }).smtpPort).toBeUndefined();
    });
  });
});
