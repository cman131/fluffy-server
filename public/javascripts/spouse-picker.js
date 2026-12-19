(function () {
  'use strict';

  var root = document.querySelector('.spouse-picker');
  if (!root) {
    return;
  }

  var codeEl = document.querySelector('#code');
  var button = document.querySelector('#lock-code-button');
  var status = document.querySelector('#spouse-status');
  var changeLink = document.querySelector('#change-code-link');
  var selection = document.querySelector('#spouse-selection');
  var options = document.querySelector('#spouse-options');

  var participantId = root.getAttribute('data-participant-id') || '';
  var existingSpouse = root.getAttribute('data-spouse-id') || '';
  var editingParticipant = participantId !== '';

  function setStatus(message) {
    status.textContent = message;
  }

  function lockCode() {
    if (!editingParticipant) {
      codeEl.setAttribute('readonly', 'readonly');
    }
  }

  function unlockCode() {
    codeEl.removeAttribute('readonly');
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
    options.appendChild(createOption('', 'N/A', existingSpouse === ''));
    participants.forEach(function (participant) {
      options.appendChild(createOption(participant._id, participant.name, participant._id === existingSpouse));
    });
    selection.hidden = false;
  }

  function showPicker(participants) {
    showOptions(participants);
    lockCode();
    button.hidden = true;
    changeLink.hidden = editingParticipant;
    setStatus('');
  }

  function resetPicker() {
    clearOptions();
    unlockCode();
    button.hidden = false;
    button.disabled = false;
    changeLink.hidden = true;
    setStatus('');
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
      setStatus('Enter an event code first.');
      return;
    }
    button.disabled = true;
    setStatus('Loading participants...');
    fetchParticipants(code).then(function (list) {
      var participants = selectableParticipants(list);
      button.disabled = false;
      if (participants.length === 0) {
        setStatus('No participants yet.');
        return;
      }
      showPicker(participants);
    }).catch(function (err) {
      button.disabled = false;
      setStatus(err.userMessage || 'Could not load participants. Please try again.');
    });
  }

  function onChangeCode(event) {
    event.preventDefault();
    resetPicker();
    codeEl.focus();
  }

  button.addEventListener('click', loadParticipants);
  changeLink.addEventListener('click', onChangeCode);

  if (editingParticipant && existingSpouse !== '') {
    loadParticipants();
  }
})();
