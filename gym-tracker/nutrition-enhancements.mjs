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

const nutrition = (await readFile('patches/SmartNutritionPage.jsx', 'utf8')).trim();
app = await replaceBetween(app, 'function NutritionPage(', 'function RemindersPage(', '// JARVIS_SMART_NUTRITION\n' + nutrition, 'NutritionPage component');
if (!app.includes('ImagePlus')) app = app.replace('BarChart3, PackageCheck', 'BarChart3, PackageCheck, ImagePlus');
await writeFile('src/App.jsx', app);

let styles = await readFile('src/styles.css', 'utf8');
if (!styles.includes('JARVIS_SMART_NUTRITION_STYLES')) {
  styles += '\n' + await readFile('patches/nutrition.css', 'utf8') + '\n' + await readFile('patches/ai-nutrition.css', 'utf8');
  await writeFile('src/styles.css', styles);
}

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
