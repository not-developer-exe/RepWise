import test from 'node:test';
import assert from 'node:assert/strict';
import { getNextSessionTarget } from '../training/progression.js';

test('suggests one additional clean rep before increasing load', () => {
  assert.deepEqual(getNextSessionTarget({ weight: 60, reps: 8 }), {
    type: 'reps',
    weightKg: 60,
    targetReps: 9,
    title: '60 kg × 9 reps',
    guidance: 'Keep the same load and aim for one additional clean rep. Stop if form breaks down.',
  });
});

test('suggests the smallest available load increase after reaching 12 reps', () => {
  assert.deepEqual(getNextSessionTarget({ weight: 60, reps: 12 }), {
    type: 'load',
    weightKg: 60,
    targetReps: 8,
    title: 'Smallest increase above 60 kg',
    guidance: 'You reached 12 reps. Use the smallest available increase and work back up from 8 clean reps.',
  });
});

test('does not suggest a target for missing or invalid strength data', () => {
  assert.equal(getNextSessionTarget(null), null);
  assert.equal(getNextSessionTarget({ weight: 0, reps: 8 }), null);
  assert.equal(getNextSessionTarget({ weight: 60, reps: 0 }), null);
});
