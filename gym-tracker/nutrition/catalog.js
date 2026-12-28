// JARVIS Nutrition catalogue v1
// Values are curated estimates per 100 g, not laboratory or brand-label values.
// Recipes, cooking oil, water content, and dairy fat can change the actual totals.

export const FOOD_CATALOG = [
  { id: 'whole-wheat-roti', name: 'Whole-wheat roti', aliases: ['roti', 'chapati', 'phulka', 'atta roti'], category: 'Grains', servingLabel: '1 medium roti', servingGrams: 40, per100g: { calories: 300, protein: 9, carbs: 52, fats: 4, fiber: 8 } },
  { id: 'cooked-white-rice', name: 'Cooked white rice', aliases: ['rice', 'plain rice', 'steamed rice', 'chawal'], category: 'Grains', servingLabel: '1 katori', servingGrams: 150, per100g: { calories: 130, protein: 2.7, carbs: 28.2, fats: 0.3, fiber: 0.4 } },
  { id: 'cooked-brown-rice', name: 'Cooked brown rice', aliases: ['brown rice'], category: 'Grains', servingLabel: '1 katori', servingGrams: 150, per100g: { calories: 123, protein: 2.7, carbs: 25.6, fats: 1, fiber: 1.6 } },
  { id: 'rolled-oats', name: 'Rolled oats (dry)', aliases: ['oats', 'oatmeal'], category: 'Grains', servingLabel: '1 small bowl dry', servingGrams: 40, per100g: { calories: 389, protein: 16.9, carbs: 66.3, fats: 6.9, fiber: 10.6 } },
  { id: 'poha-prepared', name: 'Vegetable poha (prepared)', aliases: ['poha', 'kanda poha', 'flattened rice'], category: 'Breakfast', servingLabel: '1 plate', servingGrams: 180, per100g: { calories: 150, protein: 3.2, carbs: 25.5, fats: 4, fiber: 1.8 } },
  { id: 'idli', name: 'Idli', aliases: ['idlis', 'rice idli'], category: 'Breakfast', servingLabel: '1 medium idli', servingGrams: 40, per100g: { calories: 146, protein: 4.5, carbs: 29, fats: 0.7, fiber: 1.5 } },
  { id: 'plain-dosa', name: 'Plain dosa', aliases: ['dosa', 'dosai'], category: 'Breakfast', servingLabel: '1 medium dosa', servingGrams: 80, per100g: { calories: 168, protein: 4.5, carbs: 27, fats: 4.5, fiber: 1.5 } },
  { id: 'vegetable-upma', name: 'Vegetable upma', aliases: ['upma', 'suji upma'], category: 'Breakfast', servingLabel: '1 bowl', servingGrams: 180, per100g: { calories: 150, protein: 4, carbs: 24, fats: 4, fiber: 2 } },
  { id: 'besan-chilla', name: 'Besan chilla', aliases: ['besan cheela', 'gram flour pancake'], category: 'Breakfast', servingLabel: '1 medium chilla', servingGrams: 100, per100g: { calories: 190, protein: 10, carbs: 22, fats: 7, fiber: 4 } },
  { id: 'plain-dal', name: 'Cooked dal (plain)', aliases: ['dal', 'daal', 'lentil curry', 'toor dal'], category: 'Pulses', servingLabel: '1 katori', servingGrams: 180, per100g: { calories: 116, protein: 7.5, carbs: 19.5, fats: 0.8, fiber: 7.5 } },
  { id: 'cooked-masoor-dal', name: 'Cooked masoor dal', aliases: ['red lentils', 'masoor'], category: 'Pulses', servingLabel: '1 katori', servingGrams: 180, per100g: { calories: 116, protein: 9, carbs: 20, fats: 0.4, fiber: 7.9 } },
  { id: 'cooked-moong-dal', name: 'Cooked moong dal', aliases: ['mung dal', 'yellow moong'], category: 'Pulses', servingLabel: '1 katori', servingGrams: 180, per100g: { calories: 105, protein: 7, carbs: 19, fats: 0.4, fiber: 7.6 } },
  { id: 'cooked-rajma', name: 'Rajma (cooked)', aliases: ['kidney beans', 'rajma curry'], category: 'Pulses', servingLabel: '1 katori', servingGrams: 150, per100g: { calories: 127, protein: 8.7, carbs: 22.8, fats: 0.5, fiber: 6.4 } },
  { id: 'cooked-chickpeas', name: 'Chickpeas (boiled)', aliases: ['chana', 'chole', 'kabuli chana', 'chickpea'], category: 'Pulses', servingLabel: '1 katori', servingGrams: 150, per100g: { calories: 164, protein: 8.9, carbs: 27.4, fats: 2.6, fiber: 7.6 } },
  { id: 'besan-dry', name: 'Besan (dry)', aliases: ['gram flour', 'chickpea flour'], category: 'Pulses', servingLabel: '2 tbsp', servingGrams: 30, per100g: { calories: 387, protein: 22, carbs: 58, fats: 6.7, fiber: 10.8 } },
  { id: 'roasted-chana', name: 'Roasted chana', aliases: ['bhuna chana', 'roasted gram'], category: 'Snacks', servingLabel: '1 small handful', servingGrams: 30, per100g: { calories: 369, protein: 22, carbs: 58, fats: 5.3, fiber: 13.8 } },
  { id: 'paneer', name: 'Paneer (regular)', aliases: ['cottage cheese', 'full-fat paneer'], category: 'Protein', servingLabel: '1 small portion', servingGrams: 50, per100g: { calories: 265, protein: 18.3, carbs: 1.2, fats: 20.8, fiber: 0 } },
  { id: 'low-fat-paneer', name: 'Paneer (low-fat)', aliases: ['low fat paneer', 'reduced-fat paneer'], category: 'Protein', servingLabel: '1 portion', servingGrams: 100, per100g: { calories: 170, protein: 23, carbs: 3, fats: 7, fiber: 0.3 } },
  { id: 'plain-curd', name: 'Plain curd (dahi)', aliases: ['curd', 'dahi', 'yogurt', 'homemade curd'], category: 'Dairy', servingLabel: '1 katori', servingGrams: 150, per100g: { calories: 61, protein: 3.5, carbs: 4.7, fats: 3.3, fiber: 0 } },
  { id: 'greek-yogurt', name: 'Greek yogurt (plain)', aliases: ['hung curd', 'strained yogurt'], category: 'Dairy', servingLabel: '1 bowl', servingGrams: 100, per100g: { calories: 73, protein: 10, carbs: 3.9, fats: 2, fiber: 0 } },
  { id: 'toned-milk', name: 'Toned milk', aliases: ['milk', 'doodh', 'low-fat milk'], category: 'Dairy', servingLabel: '1 glass', servingGrams: 200, per100g: { calories: 58, protein: 3.1, carbs: 4.8, fats: 3, fiber: 0 } },
  { id: 'tofu', name: 'Tofu', aliases: ['soy paneer'], category: 'Protein', servingLabel: '1 portion', servingGrams: 100, per100g: { calories: 76, protein: 8, carbs: 1.9, fats: 4.8, fiber: 0.3 } },
  { id: 'soya-chunks-dry', name: 'Soya chunks (dry)', aliases: ['soy chunks', 'nutrela', 'soya nuggets'], category: 'Protein', servingLabel: '1 small handful (dry)', servingGrams: 30, per100g: { calories: 345, protein: 52, carbs: 33, fats: 0.5, fiber: 13 } },
  { id: 'moong-sprouts', name: 'Moong sprouts', aliases: ['sprouts', 'sprouted moong'], category: 'Protein', servingLabel: '1 bowl', servingGrams: 100, per100g: { calories: 30, protein: 3, carbs: 6, fats: 0.2, fiber: 1.8 } },
  { id: 'banana', name: 'Banana', aliases: ['kela'], category: 'Fruit', servingLabel: '1 medium banana', servingGrams: 118, per100g: { calories: 89, protein: 1.1, carbs: 22.8, fats: 0.3, fiber: 2.6 } },
  { id: 'apple', name: 'Apple', aliases: ['seb'], category: 'Fruit', servingLabel: '1 medium apple', servingGrams: 182, per100g: { calories: 52, protein: 0.3, carbs: 13.8, fats: 0.2, fiber: 2.4 } },
  { id: 'orange', name: 'Orange', aliases: ['santra'], category: 'Fruit', servingLabel: '1 medium orange', servingGrams: 130, per100g: { calories: 47, protein: 0.9, carbs: 11.8, fats: 0.1, fiber: 2.4 } },
  { id: 'peanuts', name: 'Peanuts', aliases: ['groundnuts', 'moongfali'], category: 'Snacks', servingLabel: '1 tbsp', servingGrams: 15, per100g: { calories: 567, protein: 25.8, carbs: 16.1, fats: 49.2, fiber: 8.5 } },
  { id: 'almonds', name: 'Almonds', aliases: ['badam'], category: 'Snacks', servingLabel: '10 almonds', servingGrams: 12, per100g: { calories: 579, protein: 21.2, carbs: 21.6, fats: 49.9, fiber: 12.5 } },
  { id: 'roasted-makhana', name: 'Roasted makhana', aliases: ['fox nuts', 'lotus seeds'], category: 'Snacks', servingLabel: '1 bowl', servingGrams: 25, per100g: { calories: 347, protein: 9.7, carbs: 77, fats: 0.1, fiber: 7.6 } },
  { id: 'sambar', name: 'Sambar', aliases: ['sambhar'], category: 'Meals', servingLabel: '1 katori', servingGrams: 150, per100g: { calories: 70, protein: 3.5, carbs: 10, fats: 1.5, fiber: 2.5 } },
  { id: 'vegetable-pulao', name: 'Vegetable pulao', aliases: ['veg pulao', 'pulao'], category: 'Meals', servingLabel: '1 bowl', servingGrams: 200, per100g: { calories: 165, protein: 4, carbs: 25, fats: 5, fiber: 2 } },
  { id: 'paneer-bhurji', name: 'Paneer bhurji (homemade estimate)', aliases: ['paneer bhurji'], category: 'Meals', servingLabel: '1 portion', servingGrams: 150, per100g: { calories: 190, protein: 12, carbs: 6, fats: 13, fiber: 1 } },
  { id: 'aloo-paratha', name: 'Aloo paratha', aliases: ['potato paratha'], category: 'Meals', servingLabel: '1 medium paratha', servingGrams: 150, per100g: { calories: 260, protein: 6, carbs: 38, fats: 9, fiber: 4 } },
  { id: 'dhokla', name: 'Dhokla', aliases: ['khaman'], category: 'Snacks', servingLabel: '1 piece', servingGrams: 40, per100g: { calories: 160, protein: 8, carbs: 22, fats: 4, fiber: 3 } },
  { id: 'mixed-vegetable-sabzi', name: 'Mixed vegetable sabzi', aliases: ['sabzi', 'mixed veg', 'vegetable curry'], category: 'Vegetables', servingLabel: '1 katori', servingGrams: 150, per100g: { calories: 95, protein: 2.5, carbs: 10, fats: 5, fiber: 3 } },
  { id: 'boiled-potato', name: 'Boiled potato', aliases: ['aloo'], category: 'Vegetables', servingLabel: '1 medium potato', servingGrams: 150, per100g: { calories: 87, protein: 1.9, carbs: 20.1, fats: 0.1, fiber: 1.8 } },
];

const roundMacro = (value) => Math.round((value + Number.EPSILON) * 10) / 10;

export function getFoodById(id) {
  return FOOD_CATALOG.find((food) => food.id === String(id || '')) || null;
}

export function searchFoods(query = '', limit = 12) {
  const normalised = String(query || '').trim().toLocaleLowerCase('en-IN');
  const safeLimit = Math.max(1, Math.min(50, Math.floor(Number(limit) || 12)));
  if (!normalised) return FOOD_CATALOG.slice(0, safeLimit);
  return FOOD_CATALOG
    .filter((food) => [food.name, food.category, ...food.aliases].some((value) => value.toLocaleLowerCase('en-IN').includes(normalised)))
    .slice(0, safeLimit);
}

export function calculateNutrition(foodOrId, { quantity = 1, unit = 'servings' } = {}) {
  const food = typeof foodOrId === 'string' ? getFoodById(foodOrId) : foodOrId;
  if (!food?.per100g || !Number.isFinite(Number(food.servingGrams))) {
    throw new RangeError('A valid food from the JARVIS catalogue is required.');
  }
  const amount = Number(quantity);
  if (!Number.isFinite(amount) || amount <= 0) throw new RangeError('Enter a quantity greater than zero.');
  if (unit !== 'servings' && unit !== 'grams') throw new RangeError('Choose a valid unit: servings or grams.');
  if (unit === 'servings' && amount > 30) throw new RangeError('A maximum of 30 servings can be logged at once.');
  if (unit === 'grams' && amount > 3000) throw new RangeError('A maximum portion of 3000 g can be logged at once.');

  const grams = unit === 'grams' ? amount : amount * food.servingGrams;
  const scale = grams / 100;
  return {
    grams: roundMacro(grams),
    calories: Math.round(food.per100g.calories * scale),
    protein: roundMacro(food.per100g.protein * scale),
    carbs: roundMacro(food.per100g.carbs * scale),
    fats: roundMacro(food.per100g.fats * scale),
    fiber: roundMacro(food.per100g.fiber * scale),
  };
}
