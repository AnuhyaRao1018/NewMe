/**
 * theme.js — Light/Dark mode toggle with persistent preference
 */

export const Theme = {
  LIGHT: 'light',
  DARK: 'dark',

  init() {
    const saved = localStorage.getItem('ac_theme') || 'light';
    this.apply(saved);
  },

  current() {
    return document.documentElement.getAttribute('data-theme') || 'light';
  },

  apply(mode) {
    document.documentElement.setAttribute('data-theme', mode);
    localStorage.setItem('ac_theme', mode);
    // Update toggle button icon if exists
    const btn = document.getElementById('theme-toggle-btn');
    if (btn) btn.textContent = mode === 'dark' ? '☀️' : '🌙';
    const btnSettings = document.getElementById('settings-theme-toggle');
    if (btnSettings) btnSettings.checked = mode === 'dark';
  },

  toggle() {
    const next = this.current() === 'dark' ? this.LIGHT : this.DARK;
    this.apply(next);
    return next;
  },
};
