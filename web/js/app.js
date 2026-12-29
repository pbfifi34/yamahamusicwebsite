import { isConfigured } from './supabase.js';
import * as api from './api.js';
import { AuthScreen } from './auth.js';
import { todayDhakaISO, escapeHtml } from './format.js';
import * as employee from './employee.js';
import * as manage from './manage.js';
import * as performance from './performance.js';
import * as sales from './sales.js';
import * as products from './products.js';
import * as importModule from './import.js';

const MODULES = {
  employee,
  manage,
  performance,
  sales,
  products,
};

const TABS_BY_ROLE = {
  employee: ['employee', 'performance', 'sales', 'products'],
  manager: ['manage', 'performance', 'sales', 'products'],
  admin: ['manage', 'performance', 'sales', 'products'],
};

let currentProfile = null;
let currentTab = null;

const appMain = document.getElementById('app-main');
const authScreenEl = document.getElementById('screen-auth');
const pendingScreenEl = document.getElementById('screen-pending');
const configBanner = document.getElementById('config-banner');
const userBadge = document.getElementById('user-badge');
const logoutBtn = document.getElementById('logout-btn');
const themeToggle = document.getElementById('theme-toggle');
const toastEl = document.getElementById('toast');

function toast(message, duration = 3000) {
  toastEl.textContent = message;
  toastEl.classList.add('show');
  setTimeout(() => toastEl.classList.remove('show'), duration);
}

function setTheme(dark) {
  if (dark) {
    document.documentElement.classList.add('theme-dark');
    localStorage.setItem('aciyamaha-theme', 'dark');
    themeToggle.textContent = '&#127774;';
  } else {
    document.documentElement.classList.remove('theme-dark');
    localStorage.setItem('aciyamaha-theme', 'light');
    themeToggle.textContent = '&#127966;';
  }
}

function initTheme() {
  const saved = localStorage.getItem('aciyamaha-theme');
  let dark;
  if (saved === 'dark' || saved === 'light') {
    dark = saved === 'dark';
  } else {
    dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  setTheme(dark);
  themeToggle.addEventListener('click', () => {
    setTheme(!document.documentElement.classList.contains('theme-dark'));
  });
}

function routeTabFromHash() {
  const hash = location.hash.replace(/^#\//, '').split('?')[0] || 'default';
  return hash;
}

function allowedTabs(role) {
  return TABS_BY_ROLE[role] || TABS_BY_ROLE.employee;
}

function defaultTab(role) {
  const allowed = allowedTabs(role);
  return allowed[0];
}

function updateNav(role) {
  const allowed = new Set(allowedTabs(role));
  document.querySelectorAll('.tab-link').forEach((link) => {
    const tab = link.dataset.tab;
    if (allowed.has(tab)) {
      link.classList.remove('hidden');
    } else {
      link.classList.add('hidden');
    }
  });
  if (userBadge) userBadge.textContent = `${escapeHtml(currentProfile.full_name)} &middot; ${escapeHtml(currentProfile.role)}`;
}

function showTab(tab) {
  if (!currentProfile) return;
  const allowed = allowedTabs(currentProfile.role);
  if (!allowed.includes(tab)) tab = defaultTab(currentProfile.role);
  currentTab = tab;
  location.hash = `#/${tab}`;
  document.querySelectorAll('.tab-link').forEach((link) => {
    link.classList.toggle('active', link.dataset.tab === tab);
  });
  document.querySelectorAll('.screen').forEach((screen) => {
    screen.classList.add('hidden');
  });
  const screen = document.getElementById(`screen-${tab}`);
  if (screen) screen.classList.remove('hidden');
  const panel = document.getElementById(`${tab}-panel`);
  if (!panel) return;
  panel.innerHTML = '';
  const render = MODULES[tab];
  if (render && typeof render.render === 'function') {
    try {
      render.render(panel, api, currentProfile, { toast });
    } catch (err) {
      panel.innerHTML = `<div class="message message-error">${escapeHtml(err.message || 'Failed to load tab')}</div>`;
    }
  }
}

function bindNav() {
  document.querySelectorAll('.tab-link').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      showTab(link.dataset.tab);
    });
  });
  logoutBtn.addEventListener('click', async () => {
    try { await api.signOut(); } catch {}
    currentProfile = null;
    currentTab = null;
    authScreenEl.hidden = false;
    pendingScreenEl.hidden = true;
    document.querySelectorAll('.screen').forEach((screen) => screen.classList.add('hidden'));
    const authScreen = new AuthScreen({ element: authScreenEl, api, onAuthenticated: handleAuthenticated });
    authScreen.init();
  });
}

async function handleAuthenticated(profile) {
  currentProfile = profile;
  authScreenEl.hidden = true;
  pendingScreenEl.hidden = true;
  appMain.hidden = false;
  updateNav(profile.role);
  bindNav();
  const tab = routeTabFromHash();
  showTab(allowedTabs(profile.role).includes(tab) ? tab : defaultTab(profile.role));
}

async function init() {
  if (!isConfigured()) {
    if (configBanner) configBanner.hidden = false;
  }
  initTheme();
  const authScreen = new AuthScreen({ element: authScreenEl, api, onAuthenticated: handleAuthenticated });
  authScreen.init();
  window.addEventListener('hashchange', () => {
    if (!currentProfile) return;
    showTab(routeTabFromHash());
  });
}

init();
