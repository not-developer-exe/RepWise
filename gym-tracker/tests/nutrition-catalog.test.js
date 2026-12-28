import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateNutrition, getFoodById, searchFoods } from '../nutrition/catalog.js';

test('food lookup supports ids and common Indian aliases', () => {
  assert.equal(getFoodById('whole-wheat-roti')?.name, 'Whole-wheat roti');
  assert.ok(searchFoods('chapati').some((food) => food.id === 'whole-wheat-roti'));
  assert.ok(searchFoods('paneer').some((food) => food.id === 'paneer'));
  assert.equal(getFoodById('not-a-food'), null);
});

test('nutrition scales a standard portion by the number of servings', () => {
  const result = calculateNutrition('whole-wheat-roti', { quantity: 2, unit: 'servings' });
  assert.deepEqual(result, {
    grams: 80,
    calories: 240,
    protein: 7.2,
    carbs: 41.6,
    fats: 3.2,
    fiber: 6.4,
  });
});

test('nutrition scales by grams when the user weighs a portion', () => {
  const result = calculateNutrition('cooked-white-rice', { quantity: 150, unit: 'grams' });
  assert.deepEqual(result, {
    grams: 150,
    calories: 195,
    protein: 4.1,
    carbs: 42.3,
    fats: 0.5,
    fiber: 0.6,
  });
});

test('invalid food ids, units and quantities are rejected', () => {
  assert.throws(() => calculateNutrition('not-a-food', { quantity: 1 }), /food/i);
  assert.throws(() => calculateNutrition('whole-wheat-roti', { quantity: 0 }), RangeError);
  assert.throws(() => calculateNutrition('whole-wheat-roti', { quantity: 31 }), RangeError);
  assert.throws(() => calculateNutrition('whole-wheat-roti', { quantity: 1, unit: 'plates' }), /unit/i);
});
