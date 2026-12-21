const { FORM_TITLES, renderFormFailure, renderChooseFailure } = require('../../services/form-failure');

function fakeResponse() {
  const res = {};
  res.status = jest.fn(() => res);
  res.render = jest.fn(() => res);
  return res;
}

describe('renderFormFailure', () => {
  it('re-renders the form with the failure banner and a 400 by default', () => {
    const res = fakeResponse();
    renderFormFailure(res, 'registration', { message: 'Invalid email address.', values: { name: 'Ann' } });
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.render).toHaveBeenCalledWith('registration', {
      title: FORM_TITLES.registration,
      failure: true,
      message: 'Invalid email address.',
      name: 'Ann'
    });
  });

  it('uses the status it is given', () => {
    const res = fakeResponse();
    renderFormFailure(res, 'create', { status: 409, message: 'Event code already taken.', values: {} });
    expect(res.status).toHaveBeenCalledWith(409);
  });

  it('passes extra view locals through without letting them replace the failure fields', () => {
    const res = fakeResponse();
    renderFormFailure(res, 'report-shipping', {
      message: 'Missing required fields.',
      values: { email: 'a@x.com' },
      extras: { participants: [{ name: 'Bob' }], failure: false, message: 'hijacked' }
    });
    const locals = res.render.mock.calls[0][1];
    expect(locals.participants).toEqual([{ name: 'Bob' }]);
    expect(locals.failure).toBe(true);
    expect(locals.message).toBe('Missing required fields.');
  });

  it('never renders a password the caller did not pass in values', () => {
    const res = fakeResponse();
    renderFormFailure(res, 'create', { message: 'x', values: { name: 'Party' } });
    expect(JSON.stringify(res.render.mock.calls[0][1])).not.toContain('passwd');
  });

  it('has a title for every form it can re-render', () => {
    ['create', 'registration', 'report-shipping', 'report-received'].forEach((view) => {
      expect(typeof FORM_TITLES[view]).toBe('string');
    });
  });
});

describe('renderChooseFailure', () => {
  it('renders the event chooser with a failure and the given status', () => {
    const res = fakeResponse();
    renderChooseFailure(res, 404);
    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.render).toHaveBeenCalledWith('choose', { title: 'Choose Event', failure: true });
  });

  it('defaults to a 400', () => {
    const res = fakeResponse();
    renderChooseFailure(res);
    expect(res.status).toHaveBeenCalledWith(400);
  });
});
