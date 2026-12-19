const fs = require('fs');
const path = require('path');
const request = require('supertest');
const app = require('../app');

describe('static assets', () => {
  ['tokens', 'base', 'components'].forEach((name) => {
    it('serves /stylesheets/' + name + '.css as text/css when requested', async () => {
      const res = await request(app).get('/stylesheets/' + name + '.css');

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/text\/css/);
    });
  });

  it('serves /stylesheets/manage.css as text/css when requested', async () => {
    const res = await request(app).get('/stylesheets/manage.css');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/css/);
  });
});

describe('nginx site template', () => {
  it('does not serve static assets directly from the checkout', () => {
    const conf = fs.readFileSync(
      path.join(__dirname, '..', 'deploy', 'nginx-fluffy.conf.example'),
      'utf8'
    );

    expect(conf).not.toMatch(/^\s*alias\s/m);
    expect(conf).not.toMatch(/location\s+\/stylesheets\//);
  });
});
