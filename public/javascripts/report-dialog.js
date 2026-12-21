(function () {
  'use strict';

  // Loaded before edit-dialog.js so the dialogs are prepared before that script
  // opens them. Without dialog support the report links keep working as plain
  // links to the standalone pages.
  var DIALOG_IDS = ['report-shipping-dialog', 'report-received-dialog'];

  function prepareDialog(dialogId) {
    var dialog = document.getElementById(dialogId);
    if (!dialog || typeof dialog.showModal !== 'function') {
      return;
    }
    var failure = dialog.querySelector('[data-report-failure]');

    function clearFailure() {
      if (failure) {
        failure.textContent = '';
      }
    }

    var triggers = document.querySelectorAll('[data-dialog-open="' + dialogId + '"]');
    Array.prototype.forEach.call(triggers, function (trigger) {
      trigger.addEventListener('click', function (event) {
        event.preventDefault();
        clearFailure();
      });
    });
  }

  DIALOG_IDS.forEach(prepareDialog);
})();
