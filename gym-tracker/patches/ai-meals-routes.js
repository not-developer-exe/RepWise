app.post('/api/meals/batch', async (req, res) => {
  const body = req.body || {};
  const source = ['ai-text', 'ai-photo'].includes(body.source) ? body.source : null;
  if (!source) return res.status(400).json({ message: 'Invalid meal analysis source.' });
  let items;
  try {
    items = normalizeAiFoodItems(body.items);
  } catch (error) {
    return res.status(400).json({ message: error.message || 'Check the food names and nutrition values.' });
  }
  const mealTypes = ['Breakfast', 'Lunch', 'Dinner', 'Pre-workout', 'Post-workout', 'Snack', 'Drink'];
  const mealType = mealTypes.includes(body.mealType) ? body.mealType : 'Snack';
  const date = typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date)
    ? body.date
    : new Date().toISOString().slice(0, 10);
  const documents = items.map((item) => ({
    user: req.user._id, date, mealType, name: item.name,
    calories: item.calories, protein: item.protein, carbs: item.carbs,
    fats: item.fats, fiber: item.fiber, grams: item.grams,
    quantityUnit: 'manual', nutritionSource: source,
    analysisConfidence: item.confidence, portionText: item.portionText,
    analysisNote: String(body.analysisNote || '').trim().slice(0, 500),
  }));
  const meals = await Meal.insertMany(documents);
  res.status(201).json({ meals });
});

const JARVIS_AI_FOOD_ANALYSIS_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          name: { type: 'string' },
          portionText: { type: 'string' },
          grams: { type: 'number' },
          calories: { type: 'number' },
          protein: { type: 'number' },
          carbs: { type: 'number' },
          fats: { type: 'number' },
          fiber: { type: 'number' },
          confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
          assumptions: { type: 'string' },
        },
        required: ['name', 'portionText', 'grams', 'calories', 'protein', 'carbs', 'fats', 'fiber', 'confidence', 'assumptions'],
      },
    },
    overallNote: { type: 'string' },
    clarifyingQuestion: { type: 'string' },
  },
  required: ['items', 'overallNote', 'clarifyingQuestion'],
};

app.post('/api/nutrition/analyze', async (req, res) => {
  const gatewayToken = String(
    process.env.AI_GATEWAY_API_KEY ||
    req.headers['x-vercel-oidc-token'] ||
    process.env.VERCEL_OIDC_TOKEN ||
    ''
  ).trim();
  if (!gatewayToken) {
    return res.status(503).json({ message: 'AI food analysis is not connected yet. Configure Vercel AI Gateway for this project.' });
  }
  const description = String(req.body?.description || '').trim().slice(0, 1500);
  const imageDataUrl = String(req.body?.imageDataUrl || '');
  if (!description && !imageDataUrl) {
    return res.status(400).json({ message: 'Describe your meal or upload a food photo.' });
  }
  if (imageDataUrl && (imageDataUrl.length > 3800000 || !/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(imageDataUrl))) {
    return res.status(413).json({ message: 'That photo is too large or uses an unsupported image format. Choose a smaller JPG, PNG or WebP image.' });
  }

  const inputContent = [{
    type: 'input_text',
    text: [
      'Estimate the nutrition of the food the user ate. Return one item per distinct food or dish, up to 12 items.',
      'Respect quantities stated by the user. If the input is a mixed Indian meal or a photo with multiple visible dishes, separate the dishes into individual items.',
      'All nutrient values must describe the complete portion the user ate, not values per 100 grams.',
      'Estimate edible grams, calories in kcal, protein, carbohydrates, fat, and fibre.',
      'Use typical Indian preparation assumptions when relevant. Do not assume a low-oil or high-protein recipe unless stated.',
      'A photo cannot reveal exact weight, hidden oil, sugar, fillings, or recipe ingredients. Use conservative portion estimates, lower confidence when unsure, and explain assumptions.',
      'If the image or description is not food, or there is insufficient evidence to identify a dish, return an empty items array and ask one short clarifying question.',
      'Never present a visual estimate as an exact measurement. Avoid medical or weight-loss advice.',
      description ? 'User description: ' + description : 'The user supplied only a food image.',
    ].join(' '),
  }];
  if (imageDataUrl) inputContent.push({ type: 'input_image', image_url: imageDataUrl, detail: 'high' });

  try {
    const upstream = await fetch('https://ai-gateway.vercel.sh/v1/responses', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + gatewayToken,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: process.env.AI_GATEWAY_MODEL || 'openai/gpt-5-nano',
        store: false,
        max_output_tokens: 1600,
        input: [
          { role: 'system', content: [{ type: 'input_text', text: 'You are a careful food identification and nutrition-estimation assistant. Return only the requested structured result. Your estimates are uncertain when portion or ingredients are not visible.' }] },
          { role: 'user', content: inputContent },
        ],
        text: {
          format: {
            type: 'json_schema',
            name: 'jarvis_meal_nutrition',
            strict: true,
            schema: JARVIS_AI_FOOD_ANALYSIS_SCHEMA,
          },
        },
      }),
      signal: AbortSignal.timeout(40000),
    });
    if (!upstream.ok) {
      return res.status(502).json({
        message: upstream.status === 401
          ? 'AI Gateway authentication is unavailable. The site owner needs to check the Vercel deployment connection.'
          : upstream.status === 402 || upstream.status === 403
            ? 'AI Gateway needs an active payment method or available model credits. Catalogue and manual food logging are still available.'
            : upstream.status === 429
              ? 'JARVIS food analysis is busy. Please try again shortly.'
              : 'JARVIS could not analyse this meal right now. Please try again or use manual nutrition entry.',
      });
    }
    const responseBody = await upstream.json();
    const outputText = (responseBody.output || [])
      .flatMap((entry) => Array.isArray(entry.content) ? entry.content : [])
      .filter((part) => part.type === 'output_text')
      .map((part) => part.text || '')
      .join('');
    if (!outputText) return res.status(502).json({ message: 'JARVIS returned no food estimate. Please try again.' });

    let parsed;
    try { parsed = JSON.parse(outputText); }
    catch { return res.status(502).json({ message: 'JARVIS returned an unreadable estimate. Please try again.' }); }

    let items = [];
    if (Array.isArray(parsed.items) && parsed.items.length) {
      try { items = normalizeAiFoodItems(parsed.items); }
      catch { return res.status(502).json({ message: 'JARVIS returned nutrition values that could not be validated. Please try again.' }); }
    }
    res.json({
      items,
      overallNote: String(parsed.overallNote || 'Estimated values only. Check portions and ingredients before saving.').slice(0, 500),
      clarifyingQuestion: String(parsed.clarifyingQuestion || '').slice(0, 300),
    });
  } catch (error) {
    res.status(502).json({
      message: error?.name === 'TimeoutError'
        ? 'Food analysis took too long. Try a smaller, clearer photo.'
        : 'JARVIS could not analyse this meal right now. Please try again.',
    });
  }
});
