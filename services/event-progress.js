function summarizeProgress(participants) {
  const people = participants || [];
  const received = people.filter((person) => person.giftReceived).length;
  const shipped = people.filter((person) => person.giftShipped || person.giftReceived).length;
  return { total: people.length, shipped: shipped, received: received };
}

module.exports = {
  summarizeProgress
};
