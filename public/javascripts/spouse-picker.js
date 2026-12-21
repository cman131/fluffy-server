(function () {
  'use strict';

  var RESET_EVENT = 'spouse-picker:reset';

  function setUp(root) {
    var form = root.closest('form');
    var codeEl = form ? form.querySelector('[name="code"]') : null;
    var button = root.querySelector('.spouse-picker-button');
    var status = root.querySelector('.spouse-picker-status');
    var selection = root.querySelector('.spouse-picker-selection');
    var options = root.querySelector('.spouse-picker-options');
    if (!codeEl || !button || !status || !selection || !options) {
      return;
    }

    var participantId = '';
    var existingSpouse = '';
    var loadedCode = '';
    var latestRequest = 0;

    function readAttributes() {
      participantId = root.getAttribute('data-participant-id') || '';
      existingSpouse = root.getAttribute('data-spouse-id') || '';
    }

    function setStatus(message) {
      status.textContent = message;
    }

    function clearOptions() {
      options.textContent = '';
      selection.hidden = true;
    }

    function createOption(value, displayName, checked) {
      var label = document.createElement('label');
      var radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'spouse';
      radio.value = value;
      radio.checked = checked;
      label.appendChild(radio);
      label.appendChild(document.createTextNode(displayName));
      return label;
    }

    function showOptions(participants) {
      clearOptions();
      options.appendChild(createOption('', 'No one', existingSpouse === ''));
      participants.forEach(function (participant) {
        options.appendChild(createOption(participant._id, participant.name, participant._id === existingSpouse));
      });
      selection.hidden = false;
    }

    function showPicker(participants, code) {
      showOptions(participants);
      loadedCode = code;
      setStatus('');
    }

    function onCodeChanged() {
      if (loadedCode === '' || codeEl.value.trim() === loadedCode) {
        return;
      }
      clearOptions();
      loadedCode = '';
      setStatus('Event code changed. Choose who not to match with again.');
    }

    function fetchParticipants(code) {
      return fetch('/event-participants-list/' + encodeURIComponent(code)).then(function (response) {
        if (!response.ok) {
          var notFound = new Error('Event code does not exist.');
          notFound.userMessage = 'Event code does not exist.';
          throw notFound;
        }
        return response.json();
      });
    }

    function selectableParticipants(list) {
      return list.items.filter(function (participant) {
        return participant._id !== participantId;
      });
    }

    function loadParticipants() {
      var code = codeEl.value.trim();
      if (code === '') {
        setStatus('Enter your event code above first.');
        return;
      }
      var request = ++latestRequest;
      button.disabled = true;
      setStatus('Loading participants...');
      fetchParticipants(code).then(function (list) {
        if (request !== latestRequest) {
          return;
        }
        var participants = selectableParticipants(list);
        button.disabled = false;
        if (participants.length === 0) {
          setStatus('No participants yet.');
          return;
        }
        showPicker(participants, code);
      }).catch(function (err) {
        if (request !== latestRequest) {
          return;
        }
        button.disabled = false;
        setStatus(err.userMessage || 'Could not load participants. Please try again.');
      });
    }

    // Starts over for whoever the root's data attributes now describe, e.g.
    // when a shared edit dialog is reopened for a different participant.
    function reset() {
      latestRequest++;
      readAttributes();
      clearOptions();
      loadedCode = '';
      button.disabled = false;
      setStatus('');
      if (participantId !== '' && existingSpouse !== '') {
        loadParticipants();
      }
    }

    button.addEventListener('click', loadParticipants);
    codeEl.addEventListener('input', onCodeChanged);
    root.addEventListener(RESET_EVENT, reset);

    readAttributes();
    if (participantId !== '' && existingSpouse !== '') {
      loadParticipants();
    }
  }

  var roots = document.querySelectorAll('.spouse-picker');
  Array.prototype.forEach.call(roots, setUp);
})();
