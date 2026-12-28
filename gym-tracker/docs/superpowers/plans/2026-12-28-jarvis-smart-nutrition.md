# JARVIS Smart Nutrition and Workout Progression Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a deterministic Indian vegetarian food-portion logger and a next-session progression target to the existing JARVIS Fitness app.

**Architecture:** Put the food catalogue and portion calculator in one dependency-free ES module shared by the Vite client and Express server. The client previews the exact same calculation; the server revalidates the food ID and portion, calculates authoritative totals, and stores a nutrition snapshot. Replace only the current NutritionPage and add isolated styling.

**Tech Stack:** React 18, Vite 6, Node.js 22, Express, Mongoose, Node built-in test runner.

**Spec:** `docs/superpowers/specs/jarvis-smart-nutrition.md`

## Global Constraints
- Preserve the deployed `gym-tracker` application and `feature/jarvis-fitness` branch.
- No paid food API or AI service is required for automatic macro calculation.
- Existing manual and historical meal records remain readable.
- Food values are estimates; package labels and user-entered recipes take precedence.

## Review Focus
- Missing or invalid food IDs must be rejected instead of silently storing zero macros.
- Zero, negative, non-finite, or unreasonably large portions must be rejected.
- Gram-based and serving-based inputs must use the same calculator on client and server.
- Existing manual entries and old records without a food ID must remain supported.
- Food-name search must match aliases without selecting a different food accidentally.

---

### Task 1: Portion calculation core

**Files:**
- Create: `gym-tracker/nutrition/catalog.js`
- Test: `gym-tracker/tests/nutrition-catalog.test.js`

**Interfaces:**
- Produces: `getFoodById(id)`, `searchFoods(query, limit)`, and `calculateNutrition(foodId, { quantity, unit })`.
- `unit` is `servings` or `grams`; the returned object contains grams, calories, protein, carbs, fats, and fiber.

- [x] **Step 1: Write failing tests** for alias search, standard-serving scaling, gram scaling, and invalid inputs.
- [x] **Step 2: Run tests** and confirm the missing catalogue module fails.
- [x] **Step 3: Implement the shared catalogue and deterministic calculator.**
- [x] **Step 4: Run the unit tests** with `node --test tests/nutrition-catalog.test.js`.

### Task 2: Nutrition UI and persistent snapshot

**Files:**
- Modify: `gym-tracker/prepare.mjs`
- Create: `gym-tracker/nutrition-enhancements.mjs`
- Create: `gym-tracker/nutrition/catalog.js`
- Modify: generated `gym-tracker/src/App.jsx`, `gym-tracker/src/styles.css`, and `gym-tracker/server/app.js` through the build hook.

**Interfaces:**
- Consumes: the shared catalogue and calculator from Task 1.
- Produces: searchable food selection, serving/gram quantity controls, live macro preview, manual/custom-food entry, authoritative server calculations, and snapshot fields on new Meal documents.

- [x] **Step 1: Add schema fields and server-side calculation** while retaining the old manual route path.
- [x] **Step 2: Replace NutritionPage** with the catalogue-driven logger and retain manual entry.
- [x] **Step 3: Add compact responsive styling** for food search, serving selector, preview totals, and diary metadata.
- [x] **Step 4: Run tests and production build** from `gym-tracker`.

### Task 3: Actionable progressive overload

**Files:**
- Modify: `gym-tracker/nutrition-enhancements.mjs` (the generated App.jsx patch).

**Interfaces:**
- Consumes: the existing `WorkoutProgression` records and best-set selection.
- Produces: a next-session target based on the latest best completed set: add one rep while below 12 reps; once 12 reps are achieved, suggest a small load increase and a lower rep reset. It is advisory only.

- [x] **Step 1: Add the target calculation and UI** without modifying workout history.
- [x] **Step 2: Rebuild and inspect generated output** to ensure the recommendation is present and syntax is valid.

### Task 4: Release verification

**Files:**
- No additional source files.

- [x] **Step 1: Run tests and `npm run build`.**
- [ ] **Step 2: Commit the completed feature on `feature/jarvis-fitness`.**
- [x] **Step 3: Create and inspect a Vercel preview, test the deployed page, and promote only a verified production build.**


## Completion Notes

- Unit tests: 7 passed, 0 failed.
- Vite production build: passed (1,580 modules transformed).
- Express API module: imported successfully; unauthenticated POST /api/meals returned 401 as expected.
- Vercel preview: READY; static HTML and bundle feature markers verified.
- Production: READY on 2026-12-28; stable alias `jarvis-fitness-ebon.vercel.app` returned HTTP 200 and the expected feature bundle.
- Limitation: an authenticated write/read against the live MongoDB database was not exercised in this session.
- Dependency audit: npm reports 2 critical issues in Mongoose/MongoDB; the suggested remediation requires a Mongoose major-version upgrade and should be handled as a separate compatibility-tested change rather than forced into this feature release.
