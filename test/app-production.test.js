const request = require('supertest');

jest.mock('morgan', () => jest.fn(() => (req, res, next) => next()));

describe('app in production', () => {
  const originalEnv = process.env.NODE_ENV;
  let app;
  let morgan;

  beforeAll(() => {
    process.env.NODE_ENV = 'production';
    jest.isolateModules(() => {
      morgan = require('morgan');
      app = require('../app');
    });
  });

  afterAll(() => {
    process.env.NODE_ENV = originalEnv;
  });

  it('serves the home page', async () => {
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    expect(res.text).toContain('Secret Santa');
  });

  it('trusts the loopback reverse proxy', () => {
    expect(app.get('trust proxy')).toBe('loopback');
  });

  it('logs in the combined format', () => {
    expect(morgan).toHaveBeenCalledWith('combined');
  });

  it('does not leak stack traces on 404', async () => {
    const res = await request(app).get('/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.text).not.toContain('at ');
  });
});

describe('app outside production', () => {
  it('logs in the dev format', () => {
    let morgan;
    const original = process.env.NODE_ENV;
    process.env.NODE_ENV = 'test';
    try {
      jest.isolateModules(() => {
        morgan = require('morgan');
        require('../app');
      });
    } finally {
      process.env.NODE_ENV = original;
    }
    expect(morgan).toHaveBeenCalledWith('dev');
  });
});
