// The one way a rejected form submit is answered: re-render the page with an
// error status and a banner, prefilled with only the values the caller passes in.
// Nothing is redirected, so typed values never reach a URL, and the caller decides
// what is safe to echo (never the event password).

const FORM_TITLES = {
  'create': 'Create Secret Santa Event',
  'registration': 'Secret Santa - Register',
  'report-shipping': 'Secret Santa - Report shipping',
  'report-received': 'Secret Santa - Report gift received'
};

const CHOOSE_EVENT_TITLE = 'Choose Event';

// Re-renders `view` with `message` in its failure banner. `values` prefill the
// form; `extras` add other view locals (such as the participant list) and can
// never replace the title or the failure fields.
function renderFormFailure(res, view, { status = 400, message, values = {}, extras = {} }) {
  res.status(status).render(view, Object.assign({}, extras, values, {
    title: FORM_TITLES[view],
    failure: true,
    message
  }));
}

// For a failure where there is no event to go back to (bad or unknown code).
function renderChooseFailure(res, status = 400) {
  res.status(status).render('choose', { title: CHOOSE_EVENT_TITLE, failure: true });
}

module.exports = {
  FORM_TITLES,
  CHOOSE_EVENT_TITLE,
  renderFormFailure,
  renderChooseFailure
};
