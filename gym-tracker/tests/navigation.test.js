import test from 'node:test';
import assert from 'node:assert/strict';
import { appTabHash, isAppTab, resolveAppTab } from '../src/navigation.js';

test('restores supported app sections from URL fragments', () => {
  assert.equal(resolveAppTab('#/nutrition'), 'nutrition');
  assert.equal(resolveAppTab('#/history'), 'history');
  assert.equal(resolveAppTab('#/settings'), 'settings');
});

test('supports legacy fragment form and falls back safely', () => {
  assert.equal(resolveAppTab('#nutrition'), 'nutrition');
  assert.equal(resolveAppTab(''), 'home');
  assert.equal(resolveAppTab('#/not-a-section'), 'home');
});

test('writes stable URLs only for known sections', () => {
  assert.equal(isAppTab('nutrition'), true);
  assert.equal(isAppTab('unknown'), false);
  assert.equal(appTabHash('nutrition'), '#/nutrition');
  assert.equal(appTabHash('unknown'), '#/home');
});
