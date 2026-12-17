// Skill matching uses the same accent-insensitive idea as profile search.
export function skillKey(name) {
  return name
    .normalize("NFKD")
    .toLowerCase()
    .replace(/\p{M}/gu, "")
    .replaceAll("\u0131", "i")
    .replace(/\s+/g, " ")
    .trim();
}

function direction(wants, offers) {
  const available = new Set(offers.map((skill) => skillKey(skill.name)));
  const matched = wants.filter((skill) =>
    available.has(skillKey(skill.name)),
  );
  return {
    requested: wants.length,
    matched: matched.length,
    skills: matched.map((skill) => skill.name),
  };
}

export function matchProfiles(mine, other) {
  const youCanLearn = direction(mine.learn, other.teach);
  const theyCanLearn = direction(other.learn, mine.teach);
  // The percentage answers how much of the signed-in member's learning list
  // this candidate can teach. The reverse direction is context only.
  const requested = youCanLearn.requested;
  const matched = youCanLearn.matched;

  return {
    score: requested ? Math.round((matched / requested) * 100) : 0,
    requested,
    matched,
    youCanLearn,
    theyCanLearn,
  };
}
