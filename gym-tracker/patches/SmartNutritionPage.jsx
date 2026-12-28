async function prepareNutritionPhoto(file) {
  if (!file || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Choose a JPG, PNG or WebP food photo.');
  }
  if (file.size > 12 * 1024 * 1024) throw new Error('Choose a photo smaller than 12 MB.');

  let image;
  if (typeof createImageBitmap === 'function') {
    image = await createImageBitmap(file);
  } else {
    image = await new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const element = new Image();
      element.onload = () => { URL.revokeObjectURL(url); resolve(element); };
      element.onerror = () => { URL.revokeObjectURL(url); reject(new Error('This image could not be opened.')); };
      element.src = url;
    });
  }

  const scale = Math.min(1, 1280 / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Your browser could not prepare this photo.');
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  if (typeof image.close === 'function') image.close();

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
  if (!blob) throw new Error('The food photo could not be compressed.');
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('The food photo could not be read.'));
    reader.readAsDataURL(blob);
  });
}

function NutritionPage({ token, user, meals = [], suggestions, onRefresh, flash, api, Field, SectionHead, Empty, fmt }) {
  const [showForm, setShowForm] = useState(false);
  const [entryMode, setEntryMode] = useState('catalogue');
  const [search, setSearch] = useState('');
  const [selectedFoodId, setSelectedFoodId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [portionUnit, setPortionUnit] = useState('servings');
  const [mealType, setMealType] = useState('Lunch');
  const [manualName, setManualName] = useState('');
  const [manualValues, setManualValues] = useState({ calories: '', protein: '', carbs: '', fats: '', fiber: '' });
  const [foodDescription, setFoodDescription] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [photoName, setPhotoName] = useState('');
  const [analysisItems, setAnalysisItems] = useState([]);
  const [analysisSource, setAnalysisSource] = useState('');
  const [analysisNote, setAnalysisNote] = useState('');
  const [clarifyingQuestion, setClarifyingQuestion] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);

  const selectedFood = getFoodById(selectedFoodId);
  const matchingFoods = useMemo(() => searchFoods(search, 8), [search]);
  const preview = useMemo(() => {
    if (!selectedFood) return null;
    try { return calculateNutrition(selectedFood, { quantity, unit: portionUnit }); }
    catch { return null; }
  }, [selectedFood, quantity, portionUnit]);
  const totals = useMemo(() => (meals || []).reduce((total, meal) => ({
    calories: total.calories + Number(meal.calories || 0),
    protein: total.protein + Number(meal.protein || 0),
    carbs: total.carbs + Number(meal.carbs || 0),
    fats: total.fats + Number(meal.fats || 0),
    fiber: total.fiber + Number(meal.fiber || 0),
  }), { calories: 0, protein: 0, carbs: 0, fats: 0, fiber: 0 }), [meals]);
  const targets = suggestions?.targets || {
    calories: user?.profile?.calorieTarget || 2100,
    protein: user?.profile?.proteinTarget || 130,
  };
  const calorieTarget = Math.max(1, Number(targets.calories) || 2100);
  const proteinTarget = Math.max(1, Number(targets.protein) || 130);
  const calorieProgress = Math.min(100, totals.calories / calorieTarget * 100);
  const macro = (value) => Number(value || 0).toFixed(1);

  const resetAnalysis = () => {
    setAnalysisItems([]);
    setAnalysisSource('');
    setAnalysisNote('');
    setClarifyingQuestion('');
  };
  const chooseMode = (mode) => {
    setEntryMode(mode);
    resetAnalysis();
    setSelectedFoodId('');
    if (mode === 'catalogue') setSearch('');
  };
  const selectFood = (food) => {
    setSelectedFoodId(food.id);
    setSearch(food.name);
    setQuantity('1');
    setPortionUnit('servings');
  };
  const openForm = () => {
    const next = !showForm;
    setShowForm(next);
    if (next) {
      setEntryMode('catalogue');
      setSearch('');
      setSelectedFoodId('');
      setQuantity('1');
      setPortionUnit('servings');
      setMealType('Lunch');
      resetAnalysis();
    }
  };
  const updateManual = (key, value) => setManualValues((current) => ({ ...current, [key]: value }));
  const updateAnalysisItem = (index, key, value) => setAnalysisItems((items) => items.map((item, itemIndex) => itemIndex === index ? { ...item, [key]: value } : item));
  const removeAnalysisItem = (index) => setAnalysisItems((items) => items.filter((_, itemIndex) => itemIndex !== index));
  const addAnalysisItem = () => setAnalysisItems((items) => [...items, {
    name: '', portionText: '', grams: 0, calories: 0, protein: 0, carbs: 0, fats: 0,
    fiber: 0, confidence: 'low', assumptions: 'Added manually by you.',
  }]);

  const handlePhoto = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const image = await prepareNutritionPhoto(file);
      setPhotoDataUrl(image);
      setPhotoName(file.name);
      resetAnalysis();
    } catch (error) {
      flash(error.message || 'Could not prepare that photo.');
    }
  };

  const analyseMeal = async () => {
    if (entryMode === 'describe' && !foodDescription.trim()) {
      flash('Describe what you ate first.');
      return;
    }
    if (entryMode === 'photo' && !photoDataUrl) {
      flash('Take or upload a food photo first.');
      return;
    }
    setAnalyzing(true);
    resetAnalysis();
    try {
      const result = await api('/nutrition/analyze', token, {
        method: 'POST',
        body: JSON.stringify({
          description: entryMode === 'describe' ? foodDescription.trim() : '',
          imageDataUrl: entryMode === 'photo' ? photoDataUrl : '',
        }),
      });
      const items = Array.isArray(result.items) ? result.items.map((item) => ({
        name: String(item.name || ''),
        portionText: String(item.portionText || ''),
        grams: Number(item.grams || 0),
        calories: Number(item.calories || 0),
        protein: Number(item.protein || 0),
        carbs: Number(item.carbs || 0),
        fats: Number(item.fats || 0),
        fiber: Number(item.fiber || 0),
        confidence: ['high', 'medium', 'low'].includes(item.confidence) ? item.confidence : 'low',
        assumptions: String(item.assumptions || ''),
      })) : [];
      setAnalysisItems(items);
      setAnalysisSource(entryMode === 'photo' ? 'ai-photo' : 'ai-text');
      setAnalysisNote(String(result.overallNote || 'These are AI estimates. Check the portion and ingredients before saving.'));
      setClarifyingQuestion(String(result.clarifyingQuestion || ''));
      if (!items.length) flash(result.clarifyingQuestion || 'JARVIS could not confidently identify a food. Add more detail and try again.');
    } catch (error) {
      flash(error.message || 'JARVIS could not analyse that meal.');
    } finally {
      setAnalyzing(false);
    }
  };

  const saveAnalysis = async () => {
    const validItems = analysisItems.map((item) => ({
      name: String(item.name || '').trim(),
      portionText: String(item.portionText || '').trim(),
      grams: Number(item.grams || 0),
      calories: Number(item.calories || 0),
      protein: Number(item.protein || 0),
      carbs: Number(item.carbs || 0),
      fats: Number(item.fats || 0),
      fiber: Number(item.fiber || 0),
      confidence: item.confidence || 'low',
      assumptions: String(item.assumptions || ''),
    }));
    if (!validItems.length || validItems.some((item) => !item.name || ![item.grams, item.calories, item.protein, item.carbs, item.fats, item.fiber].every((value) => Number.isFinite(value) && value >= 0))) {
      flash('Check the food names and nutrition values before saving.');
      return;
    }
    setSaving(true);
    try {
      await api('/meals/batch', token, {
        method: 'POST',
        body: JSON.stringify({
          mealType,
          source: analysisSource,
          analysisNote: analysisNote.slice(0, 500),
          items: validItems,
        }),
      });
      setFoodDescription('');
      setPhotoDataUrl('');
      setPhotoName('');
      resetAnalysis();
      setShowForm(false);
      flash(validItems.length === 1 ? 'Food added to your diary.' : validItems.length + ' foods added to your diary.');
      await onRefresh();
    } catch (error) {
      flash(error.message || 'Could not save the analysed foods.');
    } finally {
      setSaving(false);
    }
  };

  const save = async (event) => {
    event.preventDefault();
    if (entryMode === 'describe' || entryMode === 'photo') {
      await saveAnalysis();
      return;
    }
    if (entryMode === 'manual' && !manualName.trim()) {
      flash('Enter the food or recipe name.');
      return;
    }
    if (entryMode === 'catalogue' && !preview) {
      flash('Choose a food and enter a valid portion.');
      return;
    }
    const payload = entryMode === 'manual'
      ? { name: manualName.trim(), mealType, ...manualValues, nutritionSource: 'manual' }
      : { foodId: selectedFoodId, quantity: Number(quantity), unit: portionUnit, mealType };
    setSaving(true);
    try {
      await api('/meals', token, { method: 'POST', body: JSON.stringify(payload) });
      setManualName('');
      setManualValues({ calories: '', protein: '', carbs: '', fats: '', fiber: '' });
      setSearch('');
      setSelectedFoodId('');
      setQuantity('1');
      setPortionUnit('servings');
      setShowForm(false);
      flash('Meal added. Your daily nutrition totals are updated.');
      await onRefresh();
    } catch (error) {
      flash(error.message);
    } finally {
      setSaving(false);
    }
  };
  const del = async (id) => {
    try {
      await api('/meals/' + id, token, { method: 'DELETE' });
      await onRefresh();
    } catch (error) {
      flash(error.message);
    }
  };
  const addIdea = (idea) => {
    setEntryMode('manual');
    setManualName(idea.name);
    setMealType('Snack');
    setManualValues({
      calories: String(idea.calories || ''), protein: String(idea.protein || ''),
      carbs: '', fats: '', fiber: '',
    });
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return <>
    <SectionHead
      eyebrow="FUEL THE WORK"
      title="Nutrition"
      subtitle="Log any food. Search the catalogue, describe your meal or let JARVIS analyse a photo."
      action={<button className="btn primary" onClick={openForm}><Plus size={16}/>{showForm ? 'Close food log' : 'Log food'}</button>}
    />
    <div className="nutrition-summary-grid">
      <div className="nutrition-summary-card nutrition-calorie-card">
        <span className="nutrition-summary-label">Calories consumed</span>
        <strong>{fmt(totals.calories)} <small>kcal</small></strong>
        <span className="nutrition-summary-foot">{Math.max(0, calorieTarget - totals.calories).toLocaleString('en-IN')} kcal remaining of {fmt(calorieTarget)}</span>
        <div className="nutrition-goal-track"><span style={{ width: calorieProgress + '%' }}/></div>
      </div>
      <div className="nutrition-summary-card"><span className="nutrition-summary-label">Protein</span><strong>{macro(totals.protein)} <small>g</small></strong><span className="nutrition-summary-foot">{Math.max(0, proteinTarget - totals.protein).toFixed(1)} g to target</span></div>
      <div className="nutrition-summary-card"><span className="nutrition-summary-label">Carbohydrates</span><strong>{macro(totals.carbs)} <small>g</small></strong><span className="nutrition-summary-foot">Daily total</span></div>
      <div className="nutrition-summary-card"><span className="nutrition-summary-label">Fat</span><strong>{macro(totals.fats)} <small>g</small></strong><span className="nutrition-summary-foot">Daily total</span></div>
      <div className="nutrition-summary-card"><span className="nutrition-summary-label">Fibre</span><strong>{macro(totals.fiber)} <small>g</small></strong><span className="nutrition-summary-foot">Daily total</span></div>
    </div>

    {showForm && <form className="panel nutrition-entry-form" onSubmit={save}>
      <div className="composer-head">
        <div><div className="eyebrow muted">FOOD ENTRY</div><h3>Add anything you ate</h3></div>
        <button type="button" className="icon-btn" aria-label="Close food entry" onClick={() => setShowForm(false)}><X size={18}/></button>
      </div>
      <div className="nutrition-form-top">
        <Field label="Meal type">
          <select value={mealType} onChange={(event) => setMealType(event.target.value)}>
            {['Breakfast', 'Lunch', 'Dinner', 'Pre-workout', 'Post-workout', 'Snack', 'Drink'].map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </Field>
      </div>
      <div className="nutrition-entry-modes" role="tablist" aria-label="Food entry method">
        <button type="button" role="tab" aria-selected={entryMode === 'catalogue'} className={entryMode === 'catalogue' ? 'active' : ''} onClick={() => chooseMode('catalogue')}>Food catalogue</button>
        <button type="button" role="tab" aria-selected={entryMode === 'describe'} className={entryMode === 'describe' ? 'active' : ''} onClick={() => chooseMode('describe')}><Sparkles size={14}/> Describe meal</button>
        <button type="button" role="tab" aria-selected={entryMode === 'photo'} className={entryMode === 'photo' ? 'active' : ''} onClick={() => chooseMode('photo')}>Upload photo</button>
        <button type="button" role="tab" aria-selected={entryMode === 'manual'} className={entryMode === 'manual' ? 'active' : ''} onClick={() => chooseMode('manual')}>Nutrition label</button>
      </div>

      {entryMode === 'describe' && <>
        <div className="nutrition-ai-intro">
          <strong>Tell JARVIS what you ate</strong>
          <span>Write naturally. Include quantities, cooking style or ingredients when you know them. JARVIS will split a mixed meal into foods.</span>
        </div>
        <Field label="Describe your food">
          <textarea rows="3" value={foodDescription} onChange={(event) => { setFoodDescription(event.target.value); resetAnalysis(); }} placeholder="Example: 2 homemade paneer parathas, one small bowl of curd and a cup of chai with sugar…"/>
        </Field>
        <div className="nutrition-ai-actions">
          <button type="button" className="btn primary" disabled={analyzing || !foodDescription.trim()} onClick={analyseMeal}>{analyzing ? 'Estimating nutrition…' : <><Sparkles size={15}/> Estimate with JARVIS</>}</button>
          <span>AI estimates; review before saving.</span>
        </div>
      </>}

      {entryMode === 'photo' && <>
        <div className="nutrition-ai-intro">
          <strong>Photograph your meal</strong>
          <span>Take a picture or choose one from your gallery. A clear photo from above works best. Add a short note if you know the ingredients or portion size.</span>
        </div>
        <label className="nutrition-photo-picker">
          <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={handlePhoto}/>
          <span className="nutrition-photo-picker-icon"><ImagePlus size={22}/></span>
          <strong>{photoDataUrl ? 'Choose a different photo' : 'Take a photo or upload from gallery'}</strong>
          <small>JPG, PNG or WebP · compressed before analysis</small>
        </label>
        {photoDataUrl && <div className="nutrition-photo-preview">
          <img src={photoDataUrl} alt="Selected meal for nutrition analysis"/>
          <div><strong>{photoName || 'Food photo selected'}</strong><button type="button" className="nutrition-mode-link" onClick={() => { setPhotoDataUrl(''); setPhotoName(''); resetAnalysis(); }}>Remove photo</button></div>
        </div>}
        <Field label="Optional note (ingredients, size, cooking method)">
          <textarea rows="2" value={foodDescription} onChange={(event) => { setFoodDescription(event.target.value); resetAnalysis(); }} placeholder="Example: Homemade rajma, one katori, cooked with a little oil…"/>
        </Field>
        <div className="nutrition-ai-actions">
          <button type="button" className="btn primary" disabled={analyzing || !photoDataUrl} onClick={analyseMeal}>{analyzing ? 'Analysing photo…' : <><Sparkles size={15}/> Analyse food photo</>}</button>
          <span>AI photo analysis uses model credits. It can estimate visible food, not hidden ingredients or exact weight.</span>
        </div>
      </>}

      {(entryMode === 'describe' || entryMode === 'photo') && analysisItems.length > 0 && <div className="nutrition-ai-results">
        <div className="nutrition-ai-results-head"><div><div className="eyebrow muted">JARVIS ESTIMATE</div><strong>Review your food items</strong></div><span>{analysisItems.length} items detected</span></div>
        {analysisNote && <p className="nutrition-ai-note">{analysisNote}</p>}
        {clarifyingQuestion && <p className="nutrition-ai-question">{clarifyingQuestion}</p>}
        <div className="nutrition-ai-item-list">
          {analysisItems.map((item, index) => <div className="nutrition-ai-item" key={index}>
            <div className="nutrition-ai-item-top">
              <strong>FOOD {String(index + 1).padStart(2, '0')}</strong>
              <span className={'nutrition-confidence ' + item.confidence}>{item.confidence} confidence</span>
              <button type="button" className="icon-btn danger" aria-label={'Remove item ' + (index + 1)} onClick={() => removeAnalysisItem(index)}><Trash2 size={14}/></button>
            </div>
            <div className="form-grid nutrition-ai-edit-grid">
              <Field label="Food name"><input value={item.name} onChange={(event) => updateAnalysisItem(index, 'name', event.target.value)}/></Field>
              <Field label="Estimated portion"><input value={item.portionText} onChange={(event) => updateAnalysisItem(index, 'portionText', event.target.value)}/></Field>
              <Field label="Approx. weight (g)"><input type="number" min="0" max="5000" value={item.grams} onChange={(event) => updateAnalysisItem(index, 'grams', event.target.value)}/></Field>
              <Field label="Calories (kcal)"><input type="number" min="0" max="10000" value={item.calories} onChange={(event) => updateAnalysisItem(index, 'calories', event.target.value)}/></Field>
              <Field label="Protein (g)"><input type="number" min="0" max="1000" step="0.1" value={item.protein} onChange={(event) => updateAnalysisItem(index, 'protein', event.target.value)}/></Field>
              <Field label="Carbs (g)"><input type="number" min="0" max="1000" step="0.1" value={item.carbs} onChange={(event) => updateAnalysisItem(index, 'carbs', event.target.value)}/></Field>
              <Field label="Fat (g)"><input type="number" min="0" max="1000" step="0.1" value={item.fats} onChange={(event) => updateAnalysisItem(index, 'fats', event.target.value)}/></Field>
              <Field label="Fibre (g)"><input type="number" min="0" max="1000" step="0.1" value={item.fiber} onChange={(event) => updateAnalysisItem(index, 'fiber', event.target.value)}/></Field>
            </div>
            {item.assumptions && <small className="nutrition-ai-assumptions">{item.assumptions}</small>}
          </div>)}
        </div>
        <button type="button" className="nutrition-mode-link" onClick={addAnalysisItem}>+ Add another food item</button>
        <div className="nutrition-ai-total">
          <span>Estimated meal total</span>
          <strong>{fmt(analysisItems.reduce((sum, item) => sum + Number(item.calories || 0), 0))} kcal · {macro(analysisItems.reduce((sum, item) => sum + Number(item.protein || 0), 0))} g protein</strong>
          <small>Calculated from the edited items above.</small>
        </div>
        <div className="composer-actions">
          <span><ShieldCheck size={14}/> Check ingredients and portions before saving.</span>
          <button type="button" className="btn primary" disabled={saving || !analysisItems.length} onClick={saveAnalysis}>{saving ? 'Saving foods…' : 'Add ' + analysisItems.length + ' food(s) to diary'} <Check size={16}/></button>
        </div>
      </div>}

      {entryMode === 'catalogue' && <>
        <Field label="Search foods">
          <input value={search} onChange={(event) => { setSearch(event.target.value); setSelectedFoodId(''); }} placeholder="Try roti, dal, rice, paneer, curd, poha…"/>
        </Field>
        <div className="nutrition-food-results" aria-label="Food search results">
          {matchingFoods.map((food) => <button type="button" className={'nutrition-food-option' + (food.id === selectedFoodId ? ' selected' : '')} key={food.id} onClick={() => selectFood(food)}>
            <span><strong>{food.name}</strong><small>{food.category} · {food.servingLabel} · about {food.servingGrams} g</small></span>
            <b>{Math.round(food.per100g.calories * food.servingGrams / 100)} kcal</b>
          </button>)}
          {!matchingFoods.length && <p className="muted-copy">No catalogue match. Switch to Describe meal or Nutrition label to add foods that are not listed.</p>}
        </div>
        {selectedFood && <div className="nutrition-selected-food">
          <div><strong>{selectedFood.name}</strong><span>Typical portion: {selectedFood.servingLabel} ({selectedFood.servingGrams} g)</span></div>
          <div className="nutrition-portion-grid">
            <Field label={portionUnit === 'grams' ? 'Weight (grams)' : 'Number of servings'}>
              <input type="number" min={portionUnit === 'grams' ? '1' : '0.1'} max={portionUnit === 'grams' ? '3000' : '30'} step={portionUnit === 'grams' ? '1' : '0.1'} value={quantity} onChange={(event) => setQuantity(event.target.value)}/>
            </Field>
            <Field label="Measure">
              <select value={portionUnit} onChange={(event) => { setPortionUnit(event.target.value); setQuantity(event.target.value === 'grams' ? String(selectedFood.servingGrams) : '1'); }}>
                <option value="servings">Standard servings</option><option value="grams">Weighed in grams</option>
              </select>
            </Field>
          </div>
          {preview && <div className="nutrition-preview">
            <div className="nutrition-preview-head"><strong>Estimated nutrition for this portion</strong><span>{preview.grams} g total</span></div>
            <div className="nutrition-preview-grid">
              <div><small>Energy</small><strong>{preview.calories} kcal</strong></div><div><small>Protein</small><strong>{macro(preview.protein)} g</strong></div><div><small>Carbs</small><strong>{macro(preview.carbs)} g</strong></div><div><small>Fat</small><strong>{macro(preview.fats)} g</strong></div><div><small>Fibre</small><strong>{macro(preview.fiber)} g</strong></div>
            </div>
          </div>}
        </div>}
        <div className="composer-actions"><span><ShieldCheck size={14}/> Food values are average estimates.</span><button className="btn primary" disabled={saving || !preview}>{saving ? 'Saving…' : 'Add to food diary'} <Check size={16}/></button></div>
      </>}

      {entryMode === 'manual' && <>
        <div className="nutrition-ai-intro"><strong>Use the nutrition label or your own recipe calculation</strong><span>Enter values for the amount you actually ate. This is best for branded products and recipes you already know.</span></div>
        <div className="form-grid nutrition-manual-grid">
          <Field label="Food / recipe name"><input value={manualName} onChange={(event) => setManualName(event.target.value)} placeholder="Your brand, homemade recipe…" required/></Field>
          <Field label="Calories (kcal)"><input type="number" min="0" max="10000" step="1" value={manualValues.calories} onChange={(event) => updateManual('calories', event.target.value)} placeholder="From recipe or label"/></Field>
          <Field label="Protein (g)"><input type="number" min="0" max="1000" step="0.1" value={manualValues.protein} onChange={(event) => updateManual('protein', event.target.value)} placeholder="0"/></Field>
          <Field label="Carbs (g)"><input type="number" min="0" max="1000" step="0.1" value={manualValues.carbs} onChange={(event) => updateManual('carbs', event.target.value)} placeholder="0"/></Field>
          <Field label="Fat (g)"><input type="number" min="0" max="1000" step="0.1" value={manualValues.fats} onChange={(event) => updateManual('fats', event.target.value)} placeholder="0"/></Field>
          <Field label="Fibre (g)"><input type="number" min="0" max="1000" step="0.1" value={manualValues.fiber} onChange={(event) => updateManual('fiber', event.target.value)} placeholder="Optional"/></Field>
        </div>
        <div className="composer-actions"><span><ShieldCheck size={14}/> Use package label values when available.</span><button className="btn primary" disabled={saving || !manualName.trim()}>{saving ? 'Saving…' : 'Add custom food'} <Check size={16}/></button></div>
      </>}
    </form>}

    <div className="nutrition-columns">
      <div className="panel nutrition-diary-panel">
        <div className="panel-head"><div><div className="eyebrow muted">TODAY</div><h3>Food diary</h3></div><span className="count-badge">{meals.length} entries</span></div>
        {meals.length ? meals.map((meal) => <div className="meal-row nutrition-diary-row" key={meal._id}>
          <div className="meal-type-icon"><Utensils size={17}/></div>
          <div className="exercise-details">
            <strong>{meal.name}</strong>
            <span>{meal.mealType} · {macro(meal.protein)} g protein · {macro(meal.carbs)} g carbs · {macro(meal.fats)} g fat</span>
            <small>{meal.nutritionSource === 'catalogue'
              ? (meal.quantityUnit === 'grams' ? meal.quantity + ' g weighed portion' : meal.quantity + ' × ' + (meal.servingLabel || 'serving')) + ' · catalogue estimate'
              : meal.nutritionSource === 'ai-photo'
                ? 'AI photo estimate · ' + (meal.analysisConfidence || 'low') + ' confidence'
                : meal.nutritionSource === 'ai-text'
                  ? 'AI text estimate · ' + (meal.analysisConfidence || 'low') + ' confidence'
                  : 'Custom / label entry'}</small>
          </div>
          <div className="meal-kcal">{fmt(meal.calories)} <small>kcal</small></div>
          <button className="icon-btn danger" aria-label={'Delete ' + meal.name} onClick={() => del(meal._id)}><Trash2 size={14}/></button>
        </div>) : <Empty message="Nothing logged yet. Add food by searching, describing it or uploading a photo." action="Add food" onClick={() => setShowForm(true)}/>}
        {meals.length > 0 && <div className="nutrition-diary-total"><span>Today so far</span><strong>{fmt(totals.calories)} kcal · {macro(totals.protein)} g protein</strong></div>}
      </div>
      <div className="panel ideas-panel">
        <div className="panel-head"><div><div className="eyebrow muted">JARVIS SUGGESTS</div><h3>Vegetarian fuel ideas</h3></div><Sparkles size={18} className="accent-icon"/></div>
        <p className="ideas-intro">Use these as quick starting points. You can also describe meals that are not in the catalogue or analyse a photo.</p>
        {(suggestions?.ideas || []).map((idea, index) => <div className="idea-row" key={idea.name}>
          <div className="idea-index">0{index + 1}</div>
          <div className="exercise-details"><strong>{idea.name}</strong><span>{idea.reason}</span><small>{idea.calories} kcal · {idea.protein} g protein</small></div>
          <button className="icon-btn" aria-label={'Add ' + idea.name} onClick={() => addIdea(idea)}><Plus size={15}/></button>
        </div>)}
        {!suggestions?.ideas?.length && <p className="muted-copy">Your targets are nearly met. Keep meals balanced and hydrate well.</p>}
        <div className="nutrition-note"><ShieldCheck size={15}/><span>AI estimates can miss hidden oil, sauces and ingredients. Review each item before it is added to your diary.</span></div>
      </div>
    </div>
  </>;
}