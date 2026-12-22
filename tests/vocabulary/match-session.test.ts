import test from "node:test";
import assert from "node:assert/strict";
import {
  ALL_EXERCISE_TYPES,
  getStagePairCounts,
  createExerciseStage,
  createSessionPlan,
  resolveEffectiveSlotKinds,
  weightedShuffle,
  type WordPair,
} from "@/app/practice/words/match/session-plan";

function generateWordPairs(count: number): WordPair[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `word-${i + 1}`,
    english: `English ${i + 1}`,
    arabic: `عربي ${i + 1}`,
    audioSrc: `https://example.com/audio/${i + 1}.mp3`,
  }));
}

test("en_ar_no_audio has 5 initial pairs, 16 swaps, english left, arabic right, and no audio", () => {
  const counts = getStagePairCounts("en_ar_no_audio");
  assert.equal(counts.initial, 5);
  assert.equal(counts.swaps, 16);

  const words = generateWordPairs(30);
  const stage = createExerciseStage("en_ar_no_audio", words);

  assert.equal(stage.type, "en_ar_no_audio");
  assert.equal(stage.leftKind, "english");
  assert.equal(stage.rightKind, "arabic");
  assert.equal(stage.hasAudio, false);
  assert.equal(stage.isListening, false);
  assert.equal(stage.hasRefill, true);
  assert.equal(stage.initialPairs.length, 5);
  assert.equal(stage.extraPairs.length, 16);
  assert.equal(stage.totalCount, 21);
  assert.equal(stage.initialSlots, 5);
  assert.equal(stage.initialLeftSlots.length, 5);
  assert.equal(stage.initialRightSlots.length, 5);
});

test("ALL_EXERCISE_TYPES includes en_ar_no_audio alongside standard exercises", () => {
  assert.ok(ALL_EXERCISE_TYPES.includes("en_ar_no_audio"));
  assert.ok(ALL_EXERCISE_TYPES.includes("en_ar_cascade"));
  assert.ok(ALL_EXERCISE_TYPES.includes("en_ar_static"));
  assert.ok(ALL_EXERCISE_TYPES.includes("audio_en"));
  assert.ok(ALL_EXERCISE_TYPES.includes("audio_ar"));
});

test("createSessionPlan creates 3 valid stages from vocabulary", () => {
  const words = generateWordPairs(30);
  const plan = createSessionPlan(words);

  assert.equal(plan.stages.length, 3);
  for (const stage of plan.stages) {
    assert.ok(stage.totalCount >= 5);
    const typing =
      stage.type === "type_arabic" || stage.type === "type_english";
    assert.equal(stage.initialSlots, typing ? 10 : 5);
    assert.equal(stage.initialPairs.length, typing ? 10 : 5);
    if (stage.type === "en_ar_no_audio") {
      assert.equal(stage.hasAudio, false);
      assert.equal(stage.extraPairs.length, 16);
      assert.equal(stage.totalCount, 21);
      assert.equal(stage.leftKind, "english");
      assert.equal(stage.rightKind, "arabic");
    }
  }
});

test("weightedShuffle prioritizes words with errors over mastered words", () => {
  const highErrorWord: WordPair = {
    id: "error-word",
    english: "Difficult word",
    arabic: "كلمة صعبة",
    errorCount: 8,
  };

  const zeroErrorWords: WordPair[] = Array.from({ length: 20 }, (_, i) => ({
    id: `mastered-${i + 1}`,
    english: `Easy word ${i + 1}`,
    arabic: `كلمة سهلة ${i + 1}`,
    errorCount: 0,
  }));

  const allWords = [highErrorWord, ...zeroErrorWords];

  // Run multiple trials to verify high-error word appears in top 5 significantly more often
  let top5Count = 0;
  const trials = 100;
  for (let t = 0; t < trials; t++) {
    const shuffled = weightedShuffle(allWords);
    const top5Ids = shuffled.slice(0, 5).map((w) => w.id);
    if (top5Ids.includes("error-word")) {
      top5Count++;
    }
  }

  // With 21 total words, uniform probability of appearing in top 5 is 5/21 ≈ 23.8%.
  // With weight 21 vs 1, weighted probability of appearing in top 5 is > 85%.
  assert.ok(
    top5Count >= 65,
    `Expected high error word to appear in top 5 in >= 65% of trials, got ${top5Count}%`,
  );
});

test("resolveEffectiveSlotKinds avoids matching Arabic with Arabic when listening is skipped", () => {
  const words = generateWordPairs(20);
  const audioAr = createExerciseStage("audio_ar", words);
  const audioEn = createExerciseStage("audio_en", words);
  const enArStatic = createExerciseStage("en_ar_static", words);

  assert.deepEqual(resolveEffectiveSlotKinds(audioAr, false), {
    leftKind: "audio",
    rightKind: "arabic",
  });
  assert.deepEqual(resolveEffectiveSlotKinds(audioAr, true), {
    leftKind: "english",
    rightKind: "arabic",
  });
  assert.deepEqual(resolveEffectiveSlotKinds(audioEn, true), {
    leftKind: "arabic",
    rightKind: "english",
  });
  assert.deepEqual(resolveEffectiveSlotKinds(enArStatic, true), {
    leftKind: "english",
    rightKind: "arabic",
  });
});
