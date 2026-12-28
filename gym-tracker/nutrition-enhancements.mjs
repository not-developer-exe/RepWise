import { readFile, writeFile } from 'node:fs/promises';

async function replaceBetween(source, startMarker, endMarker, replacement, label) {
  const start = source.indexOf(startMarker);
  const end = start < 0 ? -1 : source.indexOf(endMarker, start);
  if (start < 0 || end < 0) throw new Error('Could not locate ' + label + ' anchors in generated source.');
  return source.slice(0, start) + replacement + '\n\n' + source.slice(end);
}

let app = await readFile('src/App.jsx', 'utf8');
const reactImport = "import React, { useCallback, useEffect, useMemo, useState } from 'react';";
if (!app.includes(reactImport)) throw new Error('React import anchor not found.');
if (!app.includes("from '../nutrition/catalog.js'")) {
  app = app.replace(reactImport, reactImport + "\nimport { calculateNutrition, getFoodById, searchFoods } from '../nutrition/catalog.js';\nimport { getNextSessionTarget } from '../training/progression.js';");
}

const progression = (await readFile('patches/WorkoutProgression.jsx', 'utf8')).trim();
app = await replaceBetween(app, 'function WorkoutProgression(', 'function HomePage(', '// JARVIS_ACTIONABLE_PROGRESSION\n' + progression, 'WorkoutProgression component');

// Nutrition is split into a deferred chunk so the initial dashboard stays small.
if (!app.includes("from '../training/progression.js'")) {
  app = app.replace(reactImport, reactImport + "\nimport { getNextSessionTarget } from '../training/progression.js';");
}
const nutrition = (await readFile('patches/SmartNutritionPage.jsx', 'utf8')).trim();
const componentTags = [...new Set([...nutrition.matchAll(/<([A-Z][A-Za-z0-9]*)\b/g)].map((match) => match[1]))];
const sharedComponents = new Set(['Field', 'SectionHead', 'Empty']);
const iconNames = componentTags.filter((name) => !sharedComponents.has(name));
const nutritionModule = [
  "import React, { useMemo, useState } from 'react';",
  "import { " + iconNames.join(', ') + " } from 'lucide-react';",
  "import { calculateNutrition, getFoodById, searchFoods } from '../nutrition/catalog.js';",
  "import './nutrition.lazy.css';",
  '',
].join('\n') + nutrition + '\n\nexport default NutritionPage;\n';
await writeFile('src/NutritionPage.lazy.jsx', nutritionModule);
app = await replaceBetween(app, 'function NutritionPage(', 'function RemindersPage(', '// JARVIS_LAZY_NUTRITION_COMPONENT', 'NutritionPage component');
const routeImport = "import { resolveAppTab, isAppTab, appTabHash } from './navigation.js';";
if (!app.includes(routeImport)) app = app.replace(reactImport, reactImport + '\n' + routeImport);
if (!app.includes("const NutritionPage = React.lazy(() => import('./NutritionPage.lazy.jsx'));")) {
  app = app.replace("const API = '/api';", "const API = '/api';\nconst NutritionPage = React.lazy(() => import('./NutritionPage.lazy.jsx'));");
}
app = app.replace("const [tab, setTab] = useState('home');", "const [tab, setTab] = useState(() => resolveAppTab(window.location.hash));");

const oldNavigation = "  const navigate = (id) => { if (id === 'history') setSelectedHistoryWorkoutId(null); setTab(id); setMobileMenu(false); };\n  const openWorkoutHistory = (workoutId = null) => { setSelectedHistoryWorkoutId(workoutId || null); setTab('history'); setMobileMenu(false); };";
const newNavigation = [
  "  const writeTabRoute = (id) => {",
  "    if (!isAppTab(id)) return;",
  "    const hash = appTabHash(id);",
  "    if (window.location.hash !== hash) window.history.pushState({ tab: id }, '', window.location.pathname + window.location.search + hash);",
  "  };",
  "  const navigate = (id) => {",
  "    if (!isAppTab(id)) return;",
  "    if (id === 'history') setSelectedHistoryWorkoutId(null);",
  "    setTab(id); setMobileMenu(false); writeTabRoute(id);",
  "  };",
  "  const openWorkoutHistory = (workoutId = null) => {",
  "    setSelectedHistoryWorkoutId(workoutId || null); setTab('history'); setMobileMenu(false); writeTabRoute('history');",
  "  };"
].join('\n');
if (!app.includes(oldNavigation)) throw new Error("Navigation callback source mismatch");
app = app.replace(oldNavigation, newNavigation);

const originalRender = app.match(/\{tab==='nutrition' && <NutritionPage[^]*?\/>\}/)?.[0];
if (!originalRender) throw new Error("Nutrition render element missing");
const lazyRender = "{tab==='nutrition' && <React.Suspense fallback={<div className=\"loading-screen\"><div className=\"loader-line\"/><p>Loading nutrition tools…</p></div>}><NutritionPage token={token} user={user} meals={meals} suggestions={suggestions} onRefresh={refresh} flash={flash} api={api} Field={Field} SectionHead={SectionHead} Empty={Empty} fmt={fmt}/></React.Suspense>}";
app = app.replace(originalRender, lazyRender);
app = app.replace("const currentTitle = NAV.find(x=>x.id===tab)?.label || 'Overview';", "const currentTitle = NAV.find(x=>x.id===tab)?.label || (tab === 'settings' ? 'Settings' : 'Overview');");

const authGate = app.match(/  if \(!token\) return <AuthScreen[^]*?;\n/)?.[0];
if (!authGate) throw new Error("App auth gate missing");
const routeEffectLines = [
  "  useEffect(() => {",
  "    const syncRoute = () => { setTab(resolveAppTab(window.location.hash)); setMobileMenu(false); };",
  "    const requestedTab = window.location.hash.replace(/^#\\/?/, '').split(/[/?]/)[0];",
  "    if (!isAppTab(requestedTab)) window.history.replaceState({ tab: 'home' }, '', window.location.pathname + window.location.search + appTabHash('home'));",
  "    window.addEventListener('popstate', syncRoute);",
  "    window.addEventListener('hashchange', syncRoute);",
  "    return () => { window.removeEventListener('popstate', syncRoute); window.removeEventListener('hashchange', syncRoute); };",
  "  }, []);",
  ""
].join('\n');
app = app.replace(authGate, routeEffectLines + authGate);
await writeFile('src/App.jsx', app);

const nutritionCss = [
  '/* JARVIS_LAZY_NUTRITION_STYLES */',
  await readFile('patches/nutrition.css', 'utf8'),
  await readFile('patches/ai-nutrition.css', 'utf8')
].join('\n');
await writeFile('src/nutrition.lazy.css', nutritionCss);
let server = await readFile('server/app.js', 'utf8');
const serverImport = "import * as webpush from 'web-push';";
if (!server.includes("from '../nutrition/catalog.js'")) {
  if (!server.includes(serverImport)) throw new Error('Server import anchor not found.');
  server = server.replace(serverImport, serverImport + "\nimport { calculateNutrition, getFoodById } from '../nutrition/catalog.js';");
}
if (!server.includes("from '../nutrition/ai-estimate.js'")) {
  if (!server.includes(serverImport)) throw new Error('Server import anchor not found.');
  server = server.replace(serverImport, serverImport + "\nimport { normalizeAiFoodItems } from '../nutrition/ai-estimate.js';");
}
server = server.replace("app.use(express.json({ limit: '1mb' }));", "app.use(express.json({ limit: '4mb' }));");

const oldSchemaEnd = "  fats: { type: Number, min: 0, default: 0 }\n}, { timestamps: true });";
const newSchemaEnd = [
  "  fats: { type: Number, min: 0, default: 0 },",
  "  fiber: { type: Number, min: 0, default: 0 },",
  "  foodId: { type: String, default: '' },",
  "  quantity: { type: Number, min: 0, default: 0 },",
  "  quantityUnit: { type: String, enum: ['servings', 'grams', 'manual'], default: 'manual' },",
  "  servingGrams: { type: Number, min: 0, default: 0 },",
  "  servingLabel: { type: String, default: '' },",
  "  grams: { type: Number, min: 0, default: 0 },",
  "  nutritionSource: { type: String, enum: ['catalogue', 'manual'], default: 'manual' },",
  "  catalogueVersion: { type: Number, default: 0 }",
  "}, { timestamps: true });",
].join('\n');
if (!server.includes('nutritionSource') && !server.includes(oldSchemaEnd)) {
  throw new Error('Meal schema anchor not found.');
}
if (!server.includes('nutritionSource')) server = server.replace(oldSchemaEnd, newSchemaEnd);
server = server.replace("enum: ['catalogue', 'manual']", "enum: ['catalogue', 'manual', 'ai-text', 'ai-photo']");
if (!server.includes('analysisConfidence')) {
  server = server.replace(
    "catalogueVersion: { type: Number, default: 0 }",
    "catalogueVersion: { type: Number, default: 0 },\n  analysisConfidence: { type: String, enum: ['high', 'medium', 'low'], default: null },\n  portionText: { type: String, default: '' },\n  analysisNote: { type: String, default: '' }"
  );
}

const mealStart = server.indexOf("app.get('/api/meals',");
const suggestionStart = mealStart < 0 ? -1 : server.indexOf("app.get('/api/nutrition/suggestions'", mealStart);
if (mealStart < 0 || suggestionStart < 0) throw new Error('Meal API route anchors not found.');
const mealRoutes = (await readFile('patches/meals-routes.txt', 'utf8')).trim();
server = server.slice(0, mealStart) + mealRoutes + '\n' + server.slice(suggestionStart);
const aiRoutes = (await readFile('patches/ai-meals-routes.js', 'utf8')).trim();
if (!server.includes('JARVIS_AI_FOOD_ANALYSIS_SCHEMA')) {
  const insertAt = server.indexOf("app.get('/api/nutrition/suggestions'");
  if (insertAt < 0) throw new Error('Nutrition suggestions route anchor not found.');
  server = server.slice(0, insertAt) + aiRoutes + '\n' + server.slice(insertAt);
}

const oldSuggestionTotals = 'const totals=meals.reduce((a,m)=>({calories:a.calories+m.calories,protein:a.protein+m.protein,carbs:a.carbs+m.carbs,fats:a.fats+m.fats}),{calories:0,protein:0,carbs:0,fats:0});';
const newSuggestionTotals = 'const totals=meals.reduce((a,m)=>({calories:a.calories+m.calories,protein:a.protein+m.protein,carbs:a.carbs+m.carbs,fats:a.fats+m.fats,fiber:a.fiber+(m.fiber||0)}),{calories:0,protein:0,carbs:0,fats:0,fiber:0});';
server = server.replace(oldSuggestionTotals, newSuggestionTotals);
await writeFile('server/app.js', server);

console.log('Applied JARVIS portion-based nutrition logging and next-session progression.');
