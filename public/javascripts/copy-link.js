(function () {
  'use strict';

  function announce(button, message) {
    var status = button.parentNode.querySelector('.copy-status');
    if (status) {
      status.textContent = message;
    }
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    return Promise.reject(new Error('Clipboard unavailable'));
  }

  function onClick(event) {
    var button = event.currentTarget;
    var url = window.location.origin + button.getAttribute('data-copy-path');
    copyText(url).then(function () {
      announce(button, 'Link copied');
    }, function () {
      announce(button, url);
    });
  }

  var buttons = document.querySelectorAll('[data-copy-path]');
  Array.prototype.forEach.call(buttons, function (button) {
    button.addEventListener('click', onClick);
  });
}());
