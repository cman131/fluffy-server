const NOTICES = [
  ['iscreation', 'Event created'],
  ['isaddition', 'Participant added'],
  ['isupdated', 'Registration updated'],
  ['isshipped', 'Shipping reported'],
  ['isreceived', 'Gift receipt reported'],
  ['isedited', 'Event details updated']
];

function noticeFromQuery(query) {
  if (!query) {
    return null;
  }
  const match = NOTICES.find(([flag]) => typeof query[flag] === 'string' && query[flag] !== '');
  return match ? match[1] : null;
}

module.exports = {
  noticeFromQuery
};
