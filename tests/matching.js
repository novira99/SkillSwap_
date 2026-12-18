import test from "node:test";
import assert from "node:assert/strict";
import { matchProfiles, skillKey } from "../matching.js";

test("matching edge cases", async (t) => {
  await t.test("counts listed goals and marks only fulfilled goals", () => {
    const result = matchProfiles(
      { learn: [{ name: "Guitar" }, { name: "Piano" }], teach: [] },
      { teach: [{ name: " guitar " }], learn: [] },
    );
    assert.equal(result.score, 50);
    assert.equal(result.requested, 2);
    assert.deepEqual(result.youCanLearn.skills, ["Guitar"]);
  });

  await t.test(
    "scores the signed-in member's goals while showing reverse complements",
    () => {
      const result = matchProfiles(
        { learn: [{ name: "Guitar" }], teach: [{ name: "Python" }] },
        {
          teach: [{ name: "Guitar" }],
          learn: [{ name: "Python" }, { name: "Violin" }],
        },
      );
      assert.equal(result.score, 100);
      assert.equal(result.requested, 1);
      assert.equal(result.matched, 1);
      assert.deepEqual(result.youCanLearn.skills, ["Guitar"]);
      assert.deepEqual(result.theyCanLearn.skills, ["Python"]);
    },
  );

  await t.test("keeps denominator equal to each learning list size", () => {
    for (const count of [1, 2, 3]) {
      const learn = Array.from({ length: count }, (_, i) => ({
        name: `Skill ${i + 1}`,
      }));
      const result = matchProfiles(
        { learn, teach: [] },
        { teach: learn.slice(0, 1), learn: [{ name: "Extra candidate goal" }] },
      );
      assert.equal(result.requested, count);
      assert.equal(result.matched, 1);
      assert.equal(result.score, Math.round(100 / count));
    }
  });

  await t.test("handles one-sided goals and empty goals", () => {
    assert.equal(
      matchProfiles(
        { learn: [{ name: "Guitar" }], teach: [] },
        { teach: [{ name: "Guitar" }], learn: [] },
      ).score,
      100,
    );
    assert.equal(
      matchProfiles({ learn: [], teach: [] }, { teach: [], learn: [] }).score,
      0,
    );
  });

  await t.test(
    "normalizes accents, casing, whitespace and Turkish dotless i",
    () => {
      assert.equal(skillKey("  CAFE\u0301  "), skillKey("café"));
      assert.equal(skillKey("ISIK"), skillKey("ışık"));
      assert.equal(
        matchProfiles(
          { learn: [{ name: "  CAFÉ " }], teach: [] },
          { teach: [{ name: "cafe\u0301" }], learn: [] },
        ).score,
        100,
      );
    },
  );

  await t.test("does not match partial skill names", () => {
    assert.equal(
      matchProfiles(
        { learn: [{ name: "Java" }], teach: [] },
        { teach: [{ name: "JavaScript" }], learn: [] },
      ).score,
      0,
    );
  });
});
