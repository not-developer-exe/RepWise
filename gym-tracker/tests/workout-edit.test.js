import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeWorkoutSetEdit } from '../training/workout-edit.js';

test('normalizes a valid completed set correction', () => {
  assert.deepEqual(normalizeWorkoutSetEdit({
    setType: 'Working', weight: '40', reps: '10', rpe: '8', completed: true
  }), { setType: 'Working', weight: 40, reps: 10, rpe: 8, completed: true });
});

test('allows bodyweight sets and optional RPE', () => {
  assert.deepEqual(normalizeWorkoutSetEdit({
    setType: 'AMRAP', weight: 0, reps: 15, rpe: '', completed: true
  }), { setType: 'AMRAP', weight: 0, reps: 15, rpe: null, completed: true });
});

test('rejects invalid reps, RPE, and completion data', () => {
  assert.throws(() => normalizeWorkoutSetEdit({ weight: 10, reps: 1.5, completed: true }));
  assert.throws(() => normalizeWorkoutSetEdit({ weight: 10, reps: 5, rpe: 11, completed: true }));
  assert.throws(() => normalizeWorkoutSetEdit({ weight: 10, reps: 5, completed: 'yes' }));
  assert.throws(() => normalizeWorkoutSetEdit({ weight: 10, reps: 0, completed: true }));
});

test('rejects unsupported set types and unreasonable weights', () => {
  assert.throws(() => normalizeWorkoutSetEdit({ setType: 'Invalid', weight: 10, reps: 5, completed: true }));
  assert.throws(() => normalizeWorkoutSetEdit({ weight: 2001, reps: 5, completed: true }));
});
