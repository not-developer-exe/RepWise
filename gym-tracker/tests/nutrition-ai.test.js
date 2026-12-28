import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeAiFoodItems } from '../nutrition/ai-estimate.js';

test('normalises and rounds AI meal estimates for saving', () => {
  const [item] = normalizeAiFoodItems([{
    name: 'Paneer paratha', portionText: '1 medium paratha', grams: 140.25,
    calories: 280.4, protein: 11.26, carbs: 34.14, fats: 10.95, fiber: 4.25,
    confidence: 'medium', assumptions: 'Pan cooked with a little oil',
  }]);
  assert.deepEqual(item, {
    name: 'Paneer paratha', portionText: '1 medium paratha', grams: 140.3,
    calories: 280, protein: 11.3, carbs: 34.1, fats: 11, fiber: 4.3,
    confidence: 'medium', assumptions: 'Pan cooked with a little oil',
  });
});

test('rejects missing names, invalid nutrients, and oversized result sets', () => {
  assert.throws(() => normalizeAiFoodItems([]), /between 1 and 12/i);
  assert.throws(() => normalizeAiFoodItems([{ name: '', grams: 1, calories: 1, protein: 1, carbs: 1, fats: 1, fiber: 1 }]), /name/i);
  assert.throws(() => normalizeAiFoodItems([{ name: 'Rice', grams: 1, calories: -1, protein: 1, carbs: 1, fats: 1, fiber: 1 }]), /calories/i);
  assert.throws(() => normalizeAiFoodItems(Array.from({ length: 13 }, (_, i) => ({ name: 'Food ' + i, grams: 1, calories: 1, protein: 1, carbs: 1, fats: 1, fiber: 1 }))), /between 1 and 12/i);
});
