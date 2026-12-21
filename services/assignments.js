// The assignment list is a ring: each participant buys for the next one, and
// the last buys for the first.

// The participant that the participant at `index` buys a gift for.
function gifteeOf(assignments, index) {
  return assignments[(index + 1) % assignments.length];
}

// The participant who buys a gift for the participant at `index`.
function santaOf(assignments, index) {
  return assignments[(index - 1 + assignments.length) % assignments.length];
}

// True when any participant would buy for their own spouse.
function hasAdjacentSpouses(assignments) {
  return assignments.some((participant, index) => {
    const next = gifteeOf(assignments, index);
    return next.spouse == participant._id || next._id == participant.spouse;
  });
}

module.exports = { gifteeOf, santaOf, hasAdjacentSpouses };
