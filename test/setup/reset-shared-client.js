const { forgetSharedClients } = require('../../data/database');

// Each test installs its own fake Mongo driver, so no test may reuse the shared
// client a previous test left behind.
beforeEach(() => {
  forgetSharedClients();
});
