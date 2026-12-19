(function () {
  'use strict';

  var lastTrigger = null;

  function supportsDialog(dialog) {
    return typeof dialog.showModal === 'function';
  }

  function openDialog(dialog, trigger) {
    lastTrigger = trigger || null;
    if (!dialog.open) {
      dialog.showModal();
    }
  }

  function closeDialog(dialog) {
    if (dialog.open) {
      dialog.close();
    }
  }

  function returnFocus() {
    if (lastTrigger && typeof lastTrigger.focus === 'function') {
      lastTrigger.focus();
    }
  }

  function wireDialog(dialog) {
    var triggers = document.querySelectorAll('[data-dialog-open="' + dialog.id + '"]');
    var cancels = dialog.querySelectorAll('[data-dialog-close]');

    Array.prototype.forEach.call(triggers, function (trigger) {
      trigger.hidden = false;
      trigger.addEventListener('click', function () {
        openDialog(dialog, trigger);
      });
    });
    Array.prototype.forEach.call(cancels, function (cancel) {
      cancel.addEventListener('click', function () {
        closeDialog(dialog);
      });
    });
    dialog.addEventListener('close', returnFocus);

    if (dialog.getAttribute('data-reopen') === 'true') {
      openDialog(dialog, triggers[0]);
    }
  }

  var dialogs = document.querySelectorAll('dialog');
  Array.prototype.forEach.call(dialogs, function (dialog) {
    if (supportsDialog(dialog)) {
      wireDialog(dialog);
    }
  });
}());
