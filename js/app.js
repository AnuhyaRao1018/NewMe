/**
 * app.js — Main application bootstrap, router, global event handlers
 */
import { Storage }        from './storage.js';
import { Auth }           from './auth.js';
import { Theme }          from './theme.js';
import { Events }         from './events.js';
import { Calendar }       from './calendar.js';
import { Dashboard }      from './dashboard.js';
import { Personal }       from './personal.js';
import { Notifications }  from './notifications.js';
import { Search }         from './search.js';
import { GoogleCal }      from './google-cal.js';
import { IcsExport }      from './ics-export.js';
import { PdfEngine }      from './pdf-engine.js';
import { AlmanacParser }  from './almanac-parser.js';
import { HolidayParser }  from './holiday-parser.js';
import { ExamParser }     from './exam-parser.js';

/* ── Global toast helper ── */
export function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `
    <div class="toast-title">${type === 'success' ? '✅' : type === 'error' ? '❌' : 'ℹ️'}</div>
    <div class="toast-message">${message}</div>`;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 5000);
}
window.showToast = showToast;

/* ─────────────────────────────────────────────────
   APP STATE
───────────────────────────────────────────────── */
let currentUser = null;
let activeSection = 'dashboard';

/* ─────────────────────────────────────────────────
   INIT
───────────────────────────────────────────────── */
async function init() {
  // 1. Apply theme immediately (no flash)
  Theme.init();

  // 2. Handle Google OAuth callback
  if (GoogleCal.handleCallback()) {
    showToast('Google Calendar connected! ✅', 'success');
  }

  // 3. Check for existing session
  currentUser = await Auth.init();

  if (!currentUser) {
    showLoginPage();
  } else {
    await bootApp(currentUser);
  }
}

/* ─────────────────────────────────────────────────
   LOGIN PAGE
───────────────────────────────────────────────── */
function showLoginPage() {
  const loginView = document.getElementById('login-view');
  const appLayout = document.getElementById('app-layout');
  loginView.innerHTML = Auth.renderLoginForm();
  loginView.classList.remove('hidden');
  if (appLayout) appLayout.classList.add('hidden');

  document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('login-submit-btn');
    const err = document.getElementById('login-error');
    btn.disabled = true;
    btn.textContent = '⏳ Logging in...';
    try {
      const user = await Auth.login({
        name:       document.getElementById('login-name').value,
        email:      document.getElementById('login-email').value,
        department: document.getElementById('login-dept').value,
        branch:     document.getElementById('login-branch').value,
        semester:   document.getElementById('login-sem').value,
        section:    document.getElementById('login-section').value,
      });
      loginView.classList.add('hidden');
      await bootApp(user);
    } catch (ex) {
      err.textContent = ex.message;
      err.classList.remove('hidden');
      btn.disabled = false;
      btn.textContent = '🚀 Let\'s Go!';
    }
  });
}

/* ─────────────────────────────────────────────────
   BOOT APP (post login)
───────────────────────────────────────────────── */
async function bootApp(user) {
  currentUser = user;
  Dashboard.setUser(user);

  const loginView = document.getElementById('login-view');
  const appLayout = document.getElementById('app-layout');
  if (loginView) loginView.classList.add('hidden');
  if (appLayout) appLayout.classList.remove('hidden');

  // Render sidebar + header
  renderSidebar(user);
  renderHeader(user);

  // Load all events
  await Events.loadAll();

  // Navigate to dashboard
  await navigateTo('dashboard');

  // Init notifications
  try { await Notifications.init(user); } catch(e) { console.warn('Notif init:', e); }

  // Check for stored file status
  await refreshFileStatuses();
}

/* ─────────────────────────────────────────────────
   SIDEBAR
───────────────────────────────────────────────── */
function renderSidebar(user) {
  const sidebar = document.getElementById('app-sidebar');
  const initials = Auth.getInitials(user.name);
  sidebar.innerHTML = `
    <div class="sidebar-logo">
      <span class="sidebar-logo-icon">🎓</span>
      <div>
        <div class="sidebar-logo-text">AcadMe</div>
        <div class="sidebar-logo-sub">Academic Assistant</div>
      </div>
    </div>
    <nav class="sidebar-nav">
      <div class="nav-section-label">Main</div>
      ${navItem('dashboard',  '🏠', 'Dashboard')}
      ${navItem('calendar',   '📅', 'Calendar')}
      ${navItem('upcoming',   '⏰', 'Upcoming Events')}

      <div class="nav-section-label">Academic</div>
      ${navItem('exams',      '📝', 'Exams')}
      ${navItem('holidays',   '🌿', 'Holidays')}
      ${navItem('academic',   '📌', 'Academic Events')}

      <div class="nav-section-label">Personal</div>
      ${navItem('birthdays',  '🎂', 'Birthdays')}
      ${navItem('anniversaries','❤️','Anniversaries')}
      ${navItem('important',  '🚦', 'Important Days')}
      ${navItem('reminders',  '🔔', 'Reminders', 'notif-badge')}

      <div class="nav-section-label">Manage</div>
      ${navItem('search',     '🔍', 'Search')}
      ${navItem('files',      '📁', 'Files')}
      ${navItem('settings',   '⚙️', 'Settings')}
    </nav>
    <div class="sidebar-footer">
      <div class="user-chip">
        <div class="user-avatar">${initials}</div>
        <div>
          <div class="user-name">${user.name.split(' ')[0]}</div>
          <div class="user-meta">${user.department} · ${user.semester} Sem</div>
        </div>
      </div>
    </div>`;

  sidebar.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', () => navigateTo(item.dataset.section));
  });
}

function navItem(section, icon, label, badgeId = '') {
  return `<button class="nav-item" data-section="${section}">
    <span class="nav-item-icon">${icon}</span>
    <span>${label}</span>
    ${badgeId ? `<span class="nav-badge" id="${badgeId}">0</span>` : ''}
  </button>`;
}

/* ─────────────────────────────────────────────────
   HEADER
───────────────────────────────────────────────── */
function renderHeader(user) {
  document.getElementById('app-header').innerHTML = `
    <button class="menu-toggle btn btn-icon" id="menu-toggle-btn">☰</button>
    <span class="header-title" id="header-title">Dashboard</span>
    <div class="header-actions">
      <button class="btn btn-icon" id="theme-toggle-btn" title="Toggle theme">🌙</button>
      <button class="btn btn-sm btn-outline" id="header-search-btn">🔍 Search</button>
    </div>`;

  document.getElementById('theme-toggle-btn').addEventListener('click', () => Theme.toggle());
  document.getElementById('header-search-btn').addEventListener('click', () => navigateTo('search'));
  document.getElementById('menu-toggle-btn').addEventListener('click', toggleSidebar);

  // Close sidebar on overlay click
  document.getElementById('sidebar-overlay').addEventListener('click', toggleSidebar);
}

function toggleSidebar() {
  const sidebar = document.getElementById('app-sidebar');
  const overlay = document.getElementById('sidebar-overlay');
  sidebar.classList.toggle('open');
  overlay.classList.toggle('active');
}

/* ─────────────────────────────────────────────────
   ROUTER / NAVIGATION
───────────────────────────────────────────────── */
const SECTION_TITLES = {
  dashboard: '🏠 Dashboard', calendar: '📅 Calendar', upcoming: '⏰ Upcoming Events',
  exams: '📝 Exams', holidays: '🌿 Holidays', academic: '📌 Academic Events',
  birthdays: '🎂 Birthdays', anniversaries: '❤️ Anniversaries', important: '🚦 Important Days',
  reminders: '🔔 Notifications', search: '🔍 Search', files: '📁 File Management', settings: '⚙️ Settings',
};

async function navigateTo(section) {
  activeSection = section;
  document.getElementById('header-title').textContent = SECTION_TITLES[section] || section;

  // Update nav active state
  document.querySelectorAll('.nav-item').forEach(item => {
    item.classList.toggle('active', item.dataset.section === section);
  });

  // Close mobile sidebar
  document.getElementById('app-sidebar').classList.remove('open');
  document.getElementById('sidebar-overlay').classList.remove('active');

  const content = document.getElementById('app-content');
  content.innerHTML = '<div class="page-in">' + await renderSection(section) + '</div>';

  // Attach section-specific listeners
  attachSectionListeners(section);
}

async function renderSection(section) {
  switch (section) {
    case 'dashboard': return renderDashboard();
    case 'calendar':  return renderCalendarSection();
    case 'upcoming':  return renderUpcomingSection();
    case 'exams':     return renderExamsSection();
    case 'holidays':  return renderHolidaysSection();
    case 'academic':  return renderAcademicSection();
    case 'birthdays': return renderPersonalSection('birthday');
    case 'anniversaries': return renderPersonalSection('anniversary');
    case 'important': return renderPersonalSection('important');
    case 'reminders': return await renderNotificationsSection();
    case 'search':    return renderSearchSection();
    case 'files':     return renderFilesSection();
    case 'settings':  return Dashboard.renderSettings(currentUser);
    default: return '<p>Section not found.</p>';
  }
}

/* ─────────────────────────────────────────────────
   SECTION RENDERERS
───────────────────────────────────────────────── */
function renderDashboard() {
  return `
    <div class="section-header">
      <h2 class="section-title">👋 Hey, ${currentUser.name.split(' ')[0]}!</h2>
    </div>
    ${Dashboard.renderStats()}
    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <span class="card-title">⏰ Upcoming Events</span>
          <button class="btn btn-sm btn-ghost" onclick="window.navigateTo('upcoming')">View all</button>
        </div>
        ${Dashboard.renderUpcoming(5)}
      </div>
      <div class="card">
        <div class="card-header">
          <span class="card-title">📝 Next Exams</span>
          <button class="btn btn-sm btn-ghost" onclick="window.navigateTo('exams')">View all</button>
        </div>
        ${Dashboard.renderExamList()}
      </div>
    </div>`;
}

function renderCalendarSection() {
  const allEvents = Events.getCache();
  setTimeout(() => Calendar.init('calendar-mount'), 50);
  return `
    <div class="section-header">
      <h2 class="section-title"><span class="icon">📅</span>Calendar</h2>
    </div>
    <div class="calendar-container" id="calendar-mount">
      <div style="padding:40px;text-align:center;color:var(--text-muted)">Loading calendar...</div>
    </div>`;
}

function renderUpcomingSection() {
  const upcoming = Events.getUpcoming(50);
  return `
    <div class="section-header">
      <h2 class="section-title"><span class="icon">⏰</span>Upcoming Events</h2>
    </div>
    ${Search.renderFilterBar()}
    <div id="upcoming-list">
      ${Dashboard.renderUpcoming(50)}
    </div>`;
}

function renderExamsSection() {
  return `
    <div class="section-header">
      <h2 class="section-title"><span class="icon">📝</span>Exams</h2>
    </div>
    <div class="card">
      ${Dashboard.renderExamList()}
    </div>`;
}

function renderHolidaysSection() {
  return `
    <div class="section-header">
      <h2 class="section-title"><span class="icon">🌿</span>Holidays</h2>
    </div>
    <div class="card">
      ${Dashboard.renderHolidayList()}
    </div>`;
}

function renderAcademicSection() {
  const events = Events.getAcademic();
  const today = new Date().toISOString().slice(0,10);
  const upcoming = events.filter(e => e.date >= today);
  return `
    <div class="section-header">
      <h2 class="section-title"><span class="icon">📌</span>Academic Events</h2>
    </div>
    <div class="card">
      ${upcoming.length === 0 ? `<div class="empty-state"><div class="empty-state-icon">📌</div><div class="empty-state-text">No academic events found.</div></div>` :
        `<div style="display:flex;flex-direction:column;gap:6px">
          ${upcoming.map(ev => `
            <div class="event-item lift-hover">
              <span class="event-dot academic"></span>
              <div style="flex:1">
                <div class="event-title">${ev.title}</div>
                <div class="event-date">${Events.formatDate(ev.date)}</div>
                ${ev.semType ? `<div class="event-meta">${ev.semType} semester</div>` : ''}
              </div>
              <span class="badge badge-academic">in ${Events.daysUntil(ev.date)}d</span>
            </div>`).join('')}
        </div>`}
    </div>`;
}

async function renderPersonalSection(type) {
  const all  = await Personal.getAll();
  const typed = all.filter(e => e.type === type);
  const typeTitle = { birthday: 'Birthdays', anniversary: 'Anniversaries', important: 'Important Days' }[type];
  const typeIcon  = { birthday: '🎂', anniversary: '❤️', important: '🚦' }[type];
  return `
    <div class="section-header">
      <h2 class="section-title"><span class="icon">${typeIcon}</span>${typeTitle}</h2>
      <button class="btn btn-primary btn-sm" id="add-personal-btn" data-type="${type}">
        + Add ${type.charAt(0).toUpperCase()+type.slice(1)}
      </button>
    </div>
    <div class="card">
      <div id="personal-list-${type}">
        ${Personal.renderList(typed, type)}
      </div>
    </div>
    <!-- Personal Modal -->
    <div class="modal-overlay" id="personal-modal">
      <div class="modal">
        <div id="personal-modal-content">${Personal.renderAddModal(type)}</div>
      </div>
    </div>`;
}

async function renderNotificationsSection() {
  const notifs = await Notifications.loadHistory();
  return `
    <div class="section-header">
      <h2 class="section-title"><span class="icon">🔔</span>Notifications</h2>
    </div>
    <div class="card">
      <div id="notif-center-list" style="display:flex;flex-direction:column;gap:8px">
        ${notifs.length === 0 ? `<div class="empty-state"><div class="empty-state-icon">🔔</div><div class="empty-state-text">No notifications yet.</div></div>` :
          notifs.reverse().map(n => `
            <div class="event-item">
              <span class="event-dot ${n.type || 'academic'}"></span>
              <div style="flex:1">
                <div class="event-title">${n.title}</div>
                <div class="event-meta" style="white-space:pre-line">${n.body}</div>
                <div class="event-date">${new Date(n.firedAt||Date.now()).toLocaleString('en-IN')}</div>
              </div>
            </div>`).join('')}
      </div>
    </div>`;
}

function renderSearchSection() {
  const results = Search.run('');
  return `
    <div class="section-header">
      <h2 class="section-title"><span class="icon">🔍</span>Search Events</h2>
    </div>
    <div class="card" style="margin-bottom:16px">
      <input class="form-control" id="search-input" type="search" placeholder="Search events, exams, holidays..." style="margin-bottom:12px"/>
      ${Search.renderFilterBar()}
    </div>
    <div id="search-results">${Search.renderResults(results)}</div>`;
}

function renderFilesSection() {
  return `
    <div class="section-header">
      <h2 class="section-title"><span class="icon">📁</span>File Management</h2>
    </div>
    ${Dashboard.renderFileManager()}`;
}

/* ─────────────────────────────────────────────────
   SECTION EVENT LISTENERS
───────────────────────────────────────────────── */
function attachSectionListeners(section) {
  switch (section) {
    case 'settings':      attachSettingsListeners(); break;
    case 'files':         attachFileListeners(); break;
    case 'search':        attachSearchListeners(); break;
    case 'birthdays':
    case 'anniversaries':
    case 'important':     attachPersonalListeners(section); break;
  }
}

/* ── Settings ── */
function attachSettingsListeners() {
  const logoutBtn  = document.getElementById('logout-btn');
  const themeToggle= document.getElementById('settings-theme-toggle');
  const notifBtn   = document.getElementById('request-notif-btn');
  const gcConnect  = document.getElementById('gcal-connect-btn');
  const gcSync     = document.getElementById('gcal-sync-btn');
  const gcDisc     = document.getElementById('gcal-disconnect-btn');
  const icsAll     = document.getElementById('ics-all-btn');
  const icsExams   = document.getElementById('ics-exams-btn');
  const icsHols    = document.getElementById('ics-holidays-btn');

  if (logoutBtn)   logoutBtn.addEventListener('click', () => Auth.logout());
  if (themeToggle) {
    themeToggle.checked = Theme.current() === 'dark';
    themeToggle.addEventListener('change', () => Theme.toggle());
  }
  if (notifBtn)    notifBtn.addEventListener('click', async () => {
    const perm = await Notification.requestPermission();
    document.getElementById('notif-status').textContent = `Permission: ${perm}`;
    if (perm === 'granted') showToast('Notifications enabled! ✅', 'success');
  });
  if (gcConnect)   gcConnect.addEventListener('click', () => GoogleCal.connect());
  if (gcSync)      gcSync.addEventListener('click', async () => {
    const events = Events.getCache();
    const prog = document.getElementById('gcal-sync-progress');
    const fill = document.getElementById('gcal-progress-fill');
    const label= document.getElementById('gcal-progress-label');
    prog.classList.remove('hidden');
    try {
      const res = await GoogleCal.pushAll(events, (done, total) => {
        const pct = Math.round(done / total * 100);
        fill.style.width = pct + '%';
        label.textContent = `Syncing ${done} / ${total}...`;
      });
      showToast(`Synced ${res.success} events to Google Calendar!`, 'success');
    } catch(e) { showToast('Sync failed: ' + e.message, 'error'); }
    prog.classList.add('hidden');
  });
  if (gcDisc)   gcDisc.addEventListener('click', () => { GoogleCal.disconnect(); navigateTo('settings'); });
  if (icsAll)   icsAll.addEventListener('click', () => IcsExport.downloadAll(Events.getCache()));
  if (icsExams) icsExams.addEventListener('click', () => IcsExport.downloadExams(Events.getCache()));
  if (icsHols)  icsHols.addEventListener('click', () => IcsExport.downloadHolidays(Events.getCache()));
}

/* ── File Upload ── */
function attachFileListeners() {
  setupFileUpload('almanac-upload', 'almanac', async (arrayBuffer, file) => {
    updateFileProgress('almanac', 10, 'Reading PDF...');
    const pages = await PdfEngine.extractAllPages(arrayBuffer);
    updateFileProgress('almanac', 40, `Extracted ${pages.length} pages. Parsing events...`);
    const events = AlmanacParser.parse(pages);
    updateFileProgress('almanac', 80, `Found ${events.length} events. Saving...`);
    await Events.saveBatch(events, 'almanac');
    await Storage.saveFile('almanac', arrayBuffer, { name: file.name, size: file.size });
    updateFileProgress('almanac', 100, `✅ Done! ${events.length} events added.`);
    showResult('almanac', `✅ Successfully extracted ${events.length} events from ${pages.length} pages!`);
    showToast(`Almanac uploaded: ${events.length} events found!`, 'success');
    await Events.invalidate();
  });

  setupFileUpload('holiday-upload', 'holiday', async (arrayBuffer, file) => {
    updateFileProgress('holiday', 10, 'Reading PDF...');
    const pages = await PdfEngine.extractAllPages(arrayBuffer);
    updateFileProgress('holiday', 50, `Extracted ${pages.length} pages. Parsing holidays...`);
    const events = HolidayParser.parse(pages);
    updateFileProgress('holiday', 80, `Found ${events.length} holidays. Saving...`);
    await Events.saveBatch(events, 'holiday');
    await Storage.saveFile('holiday', arrayBuffer, { name: file.name, size: file.size });
    updateFileProgress('holiday', 100, `✅ Done! ${events.length} holidays added.`);
    showResult('holiday', `✅ Successfully extracted ${events.length} holidays from ${pages.length} pages!`);
    showToast(`Holiday PDF uploaded: ${events.length} holidays found!`, 'success');
    await Events.invalidate();
  });

  setupFileUpload('exam-upload', 'exam', async (arrayBuffer, file) => {
    const examType = document.getElementById('exam-type-select')?.value || '';
    updateFileProgress('exam', 10, 'Reading PDF...');
    const pages = await PdfEngine.extractAllPages(arrayBuffer);
    updateFileProgress('exam', 50, `Extracted ${pages.length} pages. Parsing timetable...`);
    const { events, gaps } = ExamParser.parse(pages, examType);
    updateFileProgress('exam', 80, `Found ${events.length} exams. Saving...`);
    // Don't clear all exams, append (different exam types can coexist)
    await Storage.saveEvents(events);
    await Storage.saveFile('exam_' + Date.now(), arrayBuffer, { name: file.name, size: file.size, examType });
    updateFileProgress('exam', 100, `✅ Done! ${events.length} exams added.`);
    showResult('exam', `✅ Extracted ${events.length} exams from ${pages.length} pages!${gaps.length > 0 ? ` Found ${gaps.length} study gaps.` : ''}`);
    showToast(`Exam timetable uploaded: ${events.length} exams!`, 'success');
    if (gaps.length > 0) await Notifications.fireGapNotifications(gaps);
    await Events.invalidate();
  });

  // Refresh stored file statuses
  refreshFileStatuses();
}

function setupFileUpload(inputId, key, handler) {
  const input   = document.getElementById(inputId);
  const dropArea= document.getElementById(`drop-${key}`);
  if (!input) return;

  const handleFile = async (file) => {
    if (!file || !file.name.endsWith('.pdf')) { showToast('Please upload a PDF file.', 'error'); return; }
    const prog = document.getElementById(`file-progress-${key}`);
    prog.classList.remove('hidden');
    try {
      const arrayBuffer = await file.arrayBuffer();
      await handler(arrayBuffer, file);
      document.getElementById(`file-status-${key}`).textContent = '✓ Uploaded';
      document.getElementById(`file-status-${key}`).className = 'badge badge-holiday';
    } catch(e) {
      console.error('File processing error:', e);
      showToast(`Error processing ${key} PDF: ${e.message}`, 'error');
      showResult(key, `❌ Error: ${e.message}`, true);
    }
  };

  input.addEventListener('change', e => e.target.files[0] && handleFile(e.target.files[0]));

  // Drag & drop
  dropArea.addEventListener('dragover', e => { e.preventDefault(); dropArea.classList.add('dragover'); });
  dropArea.addEventListener('dragleave',()  => dropArea.classList.remove('dragover'));
  dropArea.addEventListener('drop', e => {
    e.preventDefault(); dropArea.classList.remove('dragover');
    handleFile(e.dataTransfer.files[0]);
  });
}

function updateFileProgress(key, pct, label) {
  const fill = document.getElementById(`file-progress-fill-${key}`);
  const lbl  = document.getElementById(`file-progress-label-${key}`);
  if (fill) fill.style.width = pct + '%';
  if (lbl)  lbl.textContent = label;
}

function showResult(key, message, isError = false) {
  const el = document.getElementById(`file-result-${key}`);
  if (!el) return;
  el.textContent = message;
  el.classList.remove('hidden');
  el.style.background = isError ? 'var(--clr-exam)' : 'var(--clr-holiday)';
  el.style.color = isError ? 'var(--clr-exam-text)' : 'var(--clr-holiday-text)';
}

async function refreshFileStatuses() {
  const keys = ['almanac', 'holiday'];
  for (const key of keys) {
    const file = await Storage.getFile(key);
    const badge = document.getElementById(`file-status-${key}`);
    if (badge && file) {
      badge.textContent = `✓ ${file.meta?.name || 'Uploaded'}`;
      badge.className = 'badge badge-holiday';
    }
  }
}

/* ── Search ── */
function attachSearchListeners() {
  const input = document.getElementById('search-input');
  const results = document.getElementById('search-results');
  if (!input) return;

  const update = () => {
    const evs = Search.run(input.value);
    if (results) results.innerHTML = Search.renderResults(evs);
  };

  input.addEventListener('input', update);

  document.querySelectorAll('.pill').forEach(pill => {
    pill.addEventListener('click', () => {
      Search.toggleFilter(pill.dataset.filter);
      pill.classList.toggle('active');
      update();
    });
  });
}

/* ── Personal Events ── */
function attachPersonalListeners(section) {
  const typeMap = { birthdays: 'birthday', anniversaries: 'anniversary', important: 'important' };
  const type    = typeMap[section];

  const addBtn  = document.getElementById('add-personal-btn');
  const modal   = document.getElementById('personal-modal');

  if (addBtn) addBtn.addEventListener('click', () => {
    modal.classList.add('open');
  });

  document.addEventListener('click', async (e) => {
    if (e.target.id === 'close-personal-modal') modal.classList.remove('open');

    if (e.target.closest('.delete-personal-btn')) {
      const id = e.target.closest('.delete-personal-btn').dataset.id;
      if (confirm('Delete this event?')) {
        await Personal.delete(id);
        navigateTo(section);
      }
    }
  }, { signal: AbortSignal.timeout(600000) }); // auto-remove after 10 min

  const form = document.getElementById('personal-event-form');
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = document.getElementById('personal-name').value;
      const date = document.getElementById('personal-date').value;
      const note = document.getElementById('personal-note').value;
      const recurring = document.getElementById('personal-recurring').checked;
      const [, mo, day] = date.split('-');
      const storedDate = recurring ? `${mo}-${day}` : date;

      await Personal.add({ title: name, name, date: storedDate, type, note, recurring });

      // Also save to events store for calendar display
      const today = new Date().toISOString().slice(0,10);
      const year  = new Date().getFullYear();
      const calDate = recurring ? `${year}-${mo}-${day}` : date;
      await Storage.saveEvents([{
        id: `pers_${Date.now()}`, title: `${type === 'birthday' ? '🎂' : type === 'anniversary' ? '❤️' : '🚦'} ${name}`,
        date: calDate, type, recurring, source: 'personal', allDay: true, name,
      }]);

      await Events.invalidate();
      modal.classList.remove('open');
      showToast(`${type.charAt(0).toUpperCase()+type.slice(1)} added!`, 'success');
      navigateTo(section);
    });
  }
}

/* ─────────────────────────────────────────────────
   EXPOSE GLOBALS
───────────────────────────────────────────────── */
window.navigateTo = navigateTo;

/* ─────────────────────────────────────────────────
   BOOT
───────────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', init);
