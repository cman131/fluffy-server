(function () {
  'use strict';

  // Loaded before edit-dialog.js so the dialog is prepared before that script
  // opens it. Without dialog support the Message links keep working as plain
  // links to the standalone pages.
  var SANTA_DIALOG_ID = 'message-santa-dialog';
  var PARTICIPANT_DIALOG_ID = 'message-participant-dialog';

  function prepareDialog(dialogId, prepare) {
    var dialog = document.getElementById(dialogId);
    if (!dialog || typeof dialog.showModal !== 'function') {
      return;
    }
    var form = dialog.querySelector('form');
    var failure = dialog.querySelector('[data-message-failure]');

    function field(name) {
      return form.querySelector('[name="' + name + '"]');
    }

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
        field('messagebody').value = '';
        prepare(trigger, dialog, field);
      });
    });
  }

  // The sender keeps their email from an earlier attempt; only the message resets.
  prepareDialog(SANTA_DIALOG_ID, function () {});

  prepareDialog(PARTICIPANT_DIALOG_ID, function (trigger, dialog, field) {
    var recipient = trigger.getAttribute('data-recipient') || '';
    var label = dialog.querySelector('[data-message-recipient]');
    field('recipient').value = recipient;
    if (label) {
      label.textContent = recipient;
    }
  });
})();
