const fs = require('fs');
const path = require('path');
const { loadConfig, ENV_KEYS } = require('../../services/app-config');

describe('loadConfig', () => {
  it('reads every key from the environment, coercing types', () => {
    const env = {
      MONGODB_URI: 'mongodb://env',
      SITE_BASE_URL: 'https://env.example.com',
      SMTP_HOST: 'smtp.env.example.com',
      SMTP_PORT: '465',
      SMTP_SECURE: 'true',
      SMTP_USER: 'env@example.com',
      SMTP_PASS: 'env-pass',
      SMTP_FROM: 'noreply@env.example.com',
      SMTP_REJECT_UNAUTHORIZED: 'false'
    };

    expect(loadConfig({ env })).toEqual({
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

  it('leaves unset keys undefined and applies boolean defaults', () => {
    const config = loadConfig({ env: {} });

    expect(config.url).toBeUndefined();
    expect(config.siteBaseUrl).toBeUndefined();
    expect(config.smtpHost).toBeUndefined();
    expect(config.smtpPort).toBeUndefined();
    expect(config.smtpUser).toBeUndefined();
    expect(config.smtpPass).toBeUndefined();
    expect(config.smtpFrom).toBeUndefined();
    expect(config.smtpSecure).toBe(false);
    expect(config.smtpRejectUnauthorized).toBe(true);
  });

  it('treats empty environment values as unset', () => {
    const config = loadConfig({ env: { SMTP_USER: '', MONGODB_URI: '' } });

    expect(config.smtpUser).toBeUndefined();
    expect(config.url).toBeUndefined();
  });

  it('ignores the old FLUFFY_ prefixed variables', () => {
    const config = loadConfig({
      env: { FLUFFY_MONGO_URL: 'mongodb://old', FLUFFY_SMTP_USER: 'old@example.com' }
    });

    expect(config.url).toBeUndefined();
    expect(config.smtpUser).toBeUndefined();
  });

  it('strips a trailing slash from the site base URL', () => {
    const config = loadConfig({ env: { SITE_BASE_URL: 'https://env.example.com/' } });

    expect(config.siteBaseUrl).toBe('https://env.example.com');
  });

  it('reads process.env when no env option is given', () => {
    const original = process.env.MONGODB_URI;
    process.env.MONGODB_URI = 'mongodb://process-env';
    try {
      expect(loadConfig().url).toBe('mongodb://process-env');
    } finally {
      if (original === undefined) {
        delete process.env.MONGODB_URI;
      } else {
        process.env.MONGODB_URI = original;
      }
    }
  });

  describe('type coercion', () => {
    it('lets the string "false" turn off smtpSecure and smtpRejectUnauthorized', () => {
      const config = loadConfig({
        env: { SMTP_REJECT_UNAUTHORIZED: 'false', SMTP_SECURE: 'false' }
      });

      expect(config.smtpRejectUnauthorized).toBe(false);
      expect(config.smtpSecure).toBe(false);
    });

    it('keeps TLS verification on for an unrecognised value', () => {
      const config = loadConfig({ env: { SMTP_REJECT_UNAUTHORIZED: 'nope' } });

      expect(config.smtpRejectUnauthorized).toBe(true);
    });

    it('parses the port to an integer and drops invalid ports', () => {
      expect(loadConfig({ env: { SMTP_PORT: '2525' } }).smtpPort).toBe(2525);
      expect(loadConfig({ env: { SMTP_PORT: 'abc' } }).smtpPort).toBeUndefined();
      expect(loadConfig({ env: { SMTP_PORT: '0' } }).smtpPort).toBeUndefined();
    });
  });
});

describe('.env.example', () => {
  it('documents exactly the variables loadConfig reads', () => {
    const text = fs.readFileSync(path.join(__dirname, '..', '..', '.env.example'), 'utf8');
    const documented = text
      .split(/\r?\n/)
      .filter((line) => /^[A-Z][A-Z0-9_]*=/.test(line))
      .map((line) => line.split('=')[0])
      .sort();

    expect(documented).toEqual(Object.values(ENV_KEYS).sort());
  });
});
