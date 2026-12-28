# JARVIS Smart Training and Nutrition Specification

## Goal
Turn the existing vegetarian meal diary into a portion-based food logger that calculates daily calories and macros automatically, while making the existing workout progression screen actionable.

## User flow
1. A user searches the built-in catalogue, chooses a food, picks the standard serving or switches to grams, adjusts quantity, and sees the estimated calories, protein, carbohydrates, fat, and fibre before saving.
2. A user can still log a homemade meal, branded product, or recipe with manually entered label/recipe values.
3. Saved catalogue entries include the food and portion metadata plus a nutrition snapshot. Existing meals remain readable and are not recalculated.
4. The progression screen shows a conservative next-session target based on the last logged best set; it is guidance, not an automatically applied load change.

## Constraints
- Use the current deployed React/Vite + Express/Mongoose application under gym-tracker.
- No paid API, external AI call, or mandatory network request for meal calculations.
- Keep per-user ownership and the existing meal API contract for legacy/manual records.
- Nutrition catalogue figures are estimates, not laboratory values. Recipe oil, ingredients, dairy fat, and portion sizes vary.
- Round energy to whole kcal and macros to one decimal place.
- Do not copy the ICMR-NIN IFCT tables into the product without written permission; use manually curated estimates and allow users to override them.
