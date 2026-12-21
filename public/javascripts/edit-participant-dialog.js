(function () {
  'use strict';

  // Loaded before edit-dialog.js so the form is filled before that script opens
  // the dialog. Without dialog support the Update links keep working as plain
  // links to the standalone page.
  var DIALOG_ID = 'edit-participant-dialog';

  var dialog = document.getElementById(DIALOG_ID);
  if (!dialog || typeof dialog.showModal !== 'function') {
    return;
  }

  var form = dialog.querySelector('form');
  var failure = dialog.querySelector('[data-edit-participant-failure]');
  var picker = dialog.querySelector('.spouse-picker');

  function field(name) {
    return form.querySelector('[name="' + name + '"]');
  }

  function clearFailure() {
    if (failure) {
      failure.textContent = '';
    }
  }

  function resetSpousePicker(participantId, spouseId) {
    if (!picker) {
      return;
    }
    picker.setAttribute('data-participant-id', participantId);
    picker.setAttribute('data-spouse-id', spouseId);
    picker.dispatchEvent(new CustomEvent('spouse-picker:reset'));
  }

  function fillFrom(trigger) {
    var participantId = trigger.getAttribute('data-participant-id') || '';
    var spouseId = trigger.getAttribute('data-participant-spouse') || '';
    field('participant_id').value = participantId;
    field('name').value = trigger.getAttribute('data-participant-name') || '';
    field('address').value = trigger.getAttribute('data-participant-address') || '';
    field('interests').value = trigger.getAttribute('data-participant-interests') || '';
    // The participant confirms who they are by typing their email each time.
    field('email').value = '';
    clearFailure();
    resetSpousePicker(participantId, spouseId);
  }

  var triggers = document.querySelectorAll('[data-dialog-open="' + DIALOG_ID + '"]');
  Array.prototype.forEach.call(triggers, function (trigger) {
    trigger.addEventListener('click', function (event) {
      event.preventDefault();
      fillFrom(trigger);
    });
  });
})();
