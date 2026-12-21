const EVENT_STARTED_MESSAGE = 'Event has already begun.';

// An event has started once /start has stored its santa assignments.
function isEventStarted(event) {
  return !!(event && event.santaAssignments);
}

module.exports = {
  EVENT_STARTED_MESSAGE,
  isEventStarted
};
