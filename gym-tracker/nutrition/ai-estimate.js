const nutrientLimits = {
  grams: 5000,
  calories: 10000,
  protein: 1000,
  carbs: 1000,
  fats: 1000,
  fiber: 1000,
};

const rounded = (value, places = 1) => Math.round((value + Number.EPSILON) * (10 ** places)) / (10 ** places);

export function normalizeAiFoodItems(items) {
  if (!Array.isArray(items) || items.length < 1 || items.length > 12) {
    throw new RangeError('JARVIS must return between 1 and 12 food items.');
  }

  return items.map((item) => {
    const name = String(item?.name || '').trim().slice(0, 120);
    if (!name) throw new TypeError('Every analysed food needs a name.');

    const result = { name };
    for (const [key, maximum] of Object.entries(nutrientLimits)) {
      const value = Number(item?.[key]);
      if (!Number.isFinite(value) || value < 0 || value > maximum) {
        throw new RangeError('The estimated ' + key + ' value is outside the allowed range.');
      }
      result[key] = rounded(value, key === 'calories' ? 0 : 1);
    }

    result.portionText = String(item?.portionText || '').trim().slice(0, 100);
    result.confidence = ['high', 'medium', 'low'].includes(item?.confidence) ? item.confidence : 'low';
    result.assumptions = String(item?.assumptions || '').trim().slice(0, 300);
    return result;
  });
}
