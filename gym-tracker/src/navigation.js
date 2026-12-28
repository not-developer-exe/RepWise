const APP_TABS = new Set([
  'home', 'train', 'nutrition', 'reminders', 'progress',
  'history', 'plans', 'equipment', 'jarvis', 'settings',
]);

export function isAppTab(value) {
  return typeof value === 'string' && APP_TABS.has(value);
}

export function resolveAppTab(hash = '') {
  const value = String(hash || '').replace(/^#\/?/, '').split(/[/?]/)[0];
  return isAppTab(value) ? value : 'home';
}

export function appTabHash(tab = 'home') {
  return '#/' + (isAppTab(tab) ? tab : 'home');
}
