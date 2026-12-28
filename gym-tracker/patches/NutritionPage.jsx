function NutritionPage({ token, user, meals = [], suggestions, onRefresh, flash }) {
  const [showForm, setShowForm] = useState(false);
  const [manualMode, setManualMode] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedFoodId, setSelectedFoodId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [portionUnit, setPortionUnit] = useState('servings');
  const [mealType, setMealType] = useState('Lunch');
  const [manualName, setManualName] = useState('');
  const [manualValues, setManualValues] = useState({ calories: '', protein: '', carbs: '', fats: '', fiber: '' });
  const [saving, setSaving] = useState(false);

  const selectedFood = getFoodById(selectedFoodId);
  const matchingFoods = useMemo(() => searchFoods(search, 8), [search]);
  const preview = useMemo(() => {
    if (!selectedFood) return null;
    try { return calculateNutrition(selectedFood, { quantity, unit: portionUnit }); }
    catch { return null; }
  }, [selectedFoodId, quantity, portionUnit]);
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
      setManualMode(false);
      setSearch('');
      setSelectedFoodId('');
      setQuantity('1');
      setPortionUnit('servings');
      setMealType('Lunch');
    }
  };
  const useManualEntry = () => {
    setManualMode(true);
    setSelectedFoodId('');
    setSearch('');
  };
  const useCatalogue = () => {
    setManualMode(false);
    setManualName('');
    setManualValues({ calories: '', protein: '', carbs: '', fats: '', fiber: '' });
  };
  const updateManual = (key, value) => setManualValues((current) => ({ ...current, [key]: value }));
  const save = async (event) => {
    event.preventDefault();
    if (manualMode && !manualName.trim()) {
      flash('Enter the food or recipe name.');
      return;
    }
    if (!manualMode && !preview) {
      flash('Choose a food and enter a valid portion.');
      return;
    }
    const payload = manualMode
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
      setManualMode(false);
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
    setManualMode(true);
    setManualName(idea.name);
    setMealType('Snack');
    setManualValues({
      calories: String(idea.calories || ''),
      protein: String(idea.protein || ''),
      carbs: '',
      fats: '',
      fiber: '',
    });
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return <>
    <SectionHead
      eyebrow="FUEL THE WORK"
      title="Nutrition"
      subtitle="Choose a food and portion. JARVIS calculates your calories and macros as you log."
      action={<button className="btn primary" onClick={openForm}><Plus size={16}/>{showForm ? 'Close food log' : 'Log food'}</button>}
    />
    <div className="nutrition-summary-grid">
      <div className="nutrition-summary-card nutrition-calorie-card">
        <span className="nutrition-summary-label">Calories consumed</span>
        <strong>{fmt(totals.calories)} <small>kcal</small></strong>
        <span className="nutrition-summary-foot">{Math.max(0, calorieTarget - totals.calories).toLocaleString('en-IN')} kcal remaining of {fmt(calorieTarget)}</span>
        <div className="nutrition-goal-track"><span style={{ width: calorieProgress + '%' }}/></div>
      </div>
      <div className="nutrition-summary-card">
        <span className="nutrition-summary-label">Protein</span>
        <strong>{macro(totals.protein)} <small>g</small></strong>
        <span className="nutrition-summary-foot">{Math.max(0, proteinTarget - totals.protein).toFixed(1)} g to target</span>
      </div>
      <div className="nutrition-summary-card">
        <span className="nutrition-summary-label">Carbohydrates</span>
        <strong>{macro(totals.carbs)} <small>g</small></strong>
        <span className="nutrition-summary-foot">Daily total</span>
      </div>
      <div className="nutrition-summary-card">
        <span className="nutrition-summary-label">Fat</span>
        <strong>{macro(totals.fats)} <small>g</small></strong>
        <span className="nutrition-summary-foot">Daily total</span>
      </div>
      <div className="nutrition-summary-card">
        <span className="nutrition-summary-label">Fibre</span>
        <strong>{macro(totals.fiber)} <small>g</small></strong>
        <span className="nutrition-summary-foot">Daily total</span>
      </div>
    </div>

    {showForm && <form className="panel nutrition-entry-form" onSubmit={save}>
      <div className="composer-head">
        <div><div className="eyebrow muted">FOOD ENTRY</div><h3>{manualMode ? 'Custom food or recipe' : 'Find a food'}</h3></div>
        <button type="button" className="icon-btn" aria-label="Close food entry" onClick={() => setShowForm(false)}><X size={18}/></button>
      </div>
      <div className="nutrition-form-top">
        <Field label="Meal type">
          <select value={mealType} onChange={(event) => setMealType(event.target.value)}>
            {['Breakfast', 'Lunch', 'Dinner', 'Pre-workout', 'Post-workout', 'Snack', 'Drink'].map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </Field>
        {manualMode
          ? <button type="button" className="nutrition-mode-link" onClick={useCatalogue}>Choose from food catalogue</button>
          : <button type="button" className="nutrition-mode-link" onClick={useManualEntry}>Add custom recipe or packaged-food label</button>}
      </div>

      {manualMode ? <>
        <div className="form-grid nutrition-manual-grid">
          <Field label="Food / recipe name"><input value={manualName} onChange={(event) => setManualName(event.target.value)} placeholder="Homemade paneer wrap, branded yoghurt…" required/></Field>
          <Field label="Calories (kcal)"><input type="number" min="0" max="10000" step="1" value={manualValues.calories} onChange={(event) => updateManual('calories', event.target.value)} placeholder="From recipe or label"/></Field>
          <Field label="Protein (g)"><input type="number" min="0" max="1000" step="0.1" value={manualValues.protein} onChange={(event) => updateManual('protein', event.target.value)} placeholder="0"/></Field>
          <Field label="Carbs (g)"><input type="number" min="0" max="1000" step="0.1" value={manualValues.carbs} onChange={(event) => updateManual('carbs', event.target.value)} placeholder="0"/></Field>
          <Field label="Fat (g)"><input type="number" min="0" max="1000" step="0.1" value={manualValues.fats} onChange={(event) => updateManual('fats', event.target.value)} placeholder="0"/></Field>
          <Field label="Fibre (g)"><input type="number" min="0" max="1000" step="0.1" value={manualValues.fiber} onChange={(event) => updateManual('fiber', event.target.value)} placeholder="Optional"/></Field>
        </div>
        <p className="nutrition-helper-copy">For packaged foods, copy the label values for the amount you actually ate. For a homemade recipe, use the full recipe total divided by your portion count.</p>
      </> : <>
        <Field label="Search foods">
          <input value={search} onChange={(event) => { setSearch(event.target.value); setSelectedFoodId(''); }} placeholder="Try roti, dal, rice, paneer, curd, poha…"/>
        </Field>
        <div className="nutrition-food-results" aria-label="Food search results">
          {matchingFoods.map((food) => <button type="button" className={'nutrition-food-option' + (food.id === selectedFoodId ? ' selected' : '')} key={food.id} onClick={() => selectFood(food)}>
            <span><strong>{food.name}</strong><small>{food.category} · {food.servingLabel} · about {food.servingGrams} g</small></span>
            <b>{Math.round(food.per100g.calories * food.servingGrams / 100)} kcal</b>
          </button>)}
          {!matchingFoods.length && <p className="muted-copy">No catalogue match. Add this as a custom food or recipe with label values.</p>}
        </div>
        {selectedFood && <div className="nutrition-selected-food">
          <div><strong>{selectedFood.name}</strong><span>Typical portion: {selectedFood.servingLabel} ({selectedFood.servingGrams} g)</span></div>
          <div className="nutrition-portion-grid">
            <Field label={portionUnit === 'grams' ? 'Weight (grams)' : 'Number of servings'}>
              <input type="number" min={portionUnit === 'grams' ? '1' : '0.1'} max={portionUnit === 'grams' ? '3000' : '30'} step={portionUnit === 'grams' ? '1' : '0.1'} value={quantity} onChange={(event) => setQuantity(event.target.value)}/>
            </Field>
            <Field label="Measure">
              <select value={portionUnit} onChange={(event) => { setPortionUnit(event.target.value); setQuantity(event.target.value === 'grams' ? String(selectedFood.servingGrams) : '1'); }}>
                <option value="servings">Standard servings</option>
                <option value="grams">Weighed in grams</option>
              </select>
            </Field>
          </div>
          {preview ? <div className="nutrition-preview">
            <div className="nutrition-preview-head"><strong>Estimated nutrition for this portion</strong><span>{preview.grams} g total</span></div>
            <div className="nutrition-preview-grid">
              <div><small>Energy</small><strong>{preview.calories} kcal</strong></div>
              <div><small>Protein</small><strong>{macro(preview.protein)} g</strong></div>
              <div><small>Carbs</small><strong>{macro(preview.carbs)} g</strong></div>
              <div><small>Fat</small><strong>{macro(preview.fats)} g</strong></div>
              <div><small>Fibre</small><strong>{macro(preview.fiber)} g</strong></div>
            </div>
          </div> : <p className="nutrition-helper-copy">Enter a valid positive quantity to calculate this portion.</p>}
        </div>}
        <p className="nutrition-helper-copy">Values are average estimates. Cooking oil, recipe ingredients, and dairy fat can change the actual numbers. Use grams for a closer portion estimate.</p>
      </>}

      <div className="composer-actions">
        <span><ShieldCheck size={14}/> Food values are estimates; your label or recipe values take priority.</span>
        <button className="btn primary" disabled={saving || (!manualMode && !preview) || (manualMode && !manualName.trim())}>{saving ? 'Saving…' : 'Add to food diary'} <Check size={16}/></button>
      </div>
    </form>}

    <div className="nutrition-columns">
      <div className="panel nutrition-diary-panel">
        <div className="panel-head"><div><div className="eyebrow muted">TODAY</div><h3>Food diary</h3></div><span className="count-badge">{meals.length} entries</span></div>
        {meals.length ? meals.map((meal) => <div className="meal-row nutrition-diary-row" key={meal._id}>
          <div className="meal-type-icon"><Utensils size={17}/></div>
          <div className="exercise-details">
            <strong>{meal.name}</strong>
            <span>{meal.mealType} · {macro(meal.protein)} g protein · {macro(meal.carbs)} g carbs · {macro(meal.fats)} g fat</span>
            <small>{meal.nutritionSource === 'catalogue' ? (meal.quantityUnit === 'grams' ? meal.quantity + ' g weighed portion' : meal.quantity + ' × ' + (meal.servingLabel || 'serving')) + ' · estimate' : 'Custom / label entry'}</small>
          </div>
          <div className="meal-kcal">{fmt(meal.calories)} <small>kcal</small></div>
          <button className="icon-btn danger" aria-label={'Delete ' + meal.name} onClick={() => del(meal._id)}><Trash2 size={14}/></button>
        </div>) : <Empty message="Nothing logged yet. Add a food to build today's nutrition picture." action="Add food" onClick={() => setShowForm(true)}/>}
        {meals.length > 0 && <div className="nutrition-diary-total"><span>Today so far</span><strong>{fmt(totals.calories)} kcal · {macro(totals.protein)} g protein</strong></div>}
      </div>
      <div className="panel ideas-panel">
        <div className="panel-head"><div><div className="eyebrow muted">JARVIS SUGGESTS</div><h3>Vegetarian fuel ideas</h3></div><Sparkles size={18} className="accent-icon"/></div>
        <p className="ideas-intro">Add an idea as a custom entry, then adjust its values to match your own recipe and portion.</p>
        {(suggestions?.ideas || []).map((idea, index) => <div className="idea-row" key={idea.name}>
          <div className="idea-index">0{index + 1}</div>
          <div className="exercise-details"><strong>{idea.name}</strong><span>{idea.reason}</span><small>{idea.calories} kcal · {idea.protein} g protein</small></div>
          <button className="icon-btn" aria-label={'Add ' + idea.name} onClick={() => addIdea(idea)}><Plus size={15}/></button>
        </div>)}
        {!suggestions?.ideas?.length && <p className="muted-copy">Your targets are nearly met. Keep meals balanced and hydrate well.</p>}
        <div className="nutrition-note"><ShieldCheck size={15}/><span>Nutrition targets are starting points, not medical prescriptions. Adjust them with a qualified dietitian when needed.</span></div>
      </div>
    </div>
  </>;
}