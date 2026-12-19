const { loadConfig } = require('../../services/app-config');

const FILE_CONFIG = {
  email: 'file@example.com',
  epass: 'file-pass',
  url: 'mongodb://file',
  siteBaseUrl: 'https://file.example.com',
  smtpHost: 'smtp.file.example.com'
};

describe('loadConfig', () => {
  it('reads every key from the environment when set', () => {
    const env = {
      FLUFFY_EMAIL: 'env@example.com',
      FLUFFY_EMAIL_PASSWORD: 'env-pass',
      FLUFFY_MONGO_URL: 'mongodb://env',
      FLUFFY_SITE_BASE_URL: 'https://env.example.com',
      FLUFFY_SMTP_HOST: 'smtp.env.example.com'
    };

    const config = loadConfig({ env, loadFile: () => FILE_CONFIG });

    expect(config).toEqual({
      email: 'env@example.com',
      epass: 'env-pass',
      url: 'mongodb://env',
      siteBaseUrl: 'https://env.example.com',
      smtpHost: 'smtp.env.example.com'
    });
  });

  it('falls back to the config file for keys missing from the environment', () => {
    const env = { FLUFFY_MONGO_URL: 'mongodb://env' };

    const config = loadConfig({ env, loadFile: () => FILE_CONFIG });

    expect(config.url).toBe('mongodb://env');
    expect(config.email).toBe('file@example.com');
    expect(config.epass).toBe('file-pass');
    expect(config.siteBaseUrl).toBe('https://file.example.com');
    expect(config.smtpHost).toBe('smtp.file.example.com');
  });

  it('ignores empty environment values', () => {
    const config = loadConfig({
      env: { FLUFFY_EMAIL: '' },
      loadFile: () => FILE_CONFIG
    });

    expect(config.email).toBe('file@example.com');
  });

  it('works from the environment alone when there is no config file', () => {
    const config = loadConfig({
      env: { FLUFFY_MONGO_URL: 'mongodb://env' },
      loadFile: () => undefined
    });

    expect(config.url).toBe('mongodb://env');
    expect(config.email).toBeUndefined();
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
});
