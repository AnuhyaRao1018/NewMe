/**
 * dashboard.js — Dashboard sections, stats, upcoming events, file management
 */
import { Events } from './events.js';
import { Storage } from './storage.js';
import { GoogleCal } from './google-cal.js';
import { IcsExport } from './ics-export.js';
import { ExamParser } from './exam-parser.js';

export const Dashboard = {

  user: null,

  setUser(user) { this.user = user; },

  renderStats() {
    const cache = Events.getCache();
    const today = new Date().toISOString().slice(0,10);
    const upcoming = cache.filter(e => e.date >= today);
    const exams    = upcoming.filter(e => e.type === 'exam').length;
    const holidays = upcoming.filter(e => e.type === 'holiday').length;
    const academic = upcoming.filter(e => e.type === 'academic').length;
    const personal = upcoming.filter(e => ['birthday','anniversary','important'].includes(e.type)).length;

    return `<div class="grid-4" style="margin-bottom:24px">
      <div class="stat-card lift-hover fade-up fade-up-1">
        <div class="stat-icon exam">📝</div>
        <div><div class="stat-value">${exams}</div><div class="stat-label">Upcoming Exams</div></div>
      </div>
      <div class="stat-card lift-hover fade-up fade-up-2">
        <div class="stat-icon holiday">🌿</div>
        <div><div class="stat-value">${holidays}</div><div class="stat-label">Holidays Ahead</div></div>
      </div>
      <div class="stat-card lift-hover fade-up fade-up-3">
        <div class="stat-icon academic">📌</div>
        <div><div class="stat-value">${academic}</div><div class="stat-label">Academic Events</div></div>
      </div>
      <div class="stat-card lift-hover fade-up fade-up-4">
        <div class="stat-icon personal">🎂</div>
        <div><div class="stat-value">${personal}</div><div class="stat-label">Personal Events</div></div>
      </div>
    </div>`;
  },

  renderUpcoming(limit = 8) {
    const upcoming = Events.getUpcoming(limit);
    if (upcoming.length === 0) {
      return `<div class="empty-state"><div class="empty-state-icon">✨</div><div class="empty-state-text">No upcoming events. Upload your almanac to get started!</div></div>`;
    }
    return `<div style="display:flex;flex-direction:column;gap:8px">
      ${upcoming.map(ev => {
        const days = Events.daysUntil(ev.date);
        const daysLabel = days === 0 ? '<span style="color:var(--clr-accent);font-weight:700">Today!</span>' :
                          days === 1 ? '<span style="color:var(--clr-accent)">Tomorrow</span>' :
                          `<span>In ${days} days</span>`;
        return `<div class="event-item lift-hover">
          <span class="event-dot ${Events.typeClass(ev.type)}"></span>
          <div style="flex:1">
            <div class="event-title">${Events.typeIcon(ev.type)} ${ev.title}</div>
            <div class="event-date">${Events.formatDate(ev.date)}</div>
          </div>
          <div style="text-align:right;font-size:0.78rem;color:var(--text-muted)">${daysLabel}</div>
        </div>`;
      }).join('')}
    </div>`;
  },

  renderExamList() {
    const exams = Events.getExams();
    const today = new Date().toISOString().slice(0,10);
    const upcoming = exams.filter(e => e.date >= today);
    const past     = exams.filter(e => e.date < today).slice(-3);

    if (exams.length === 0) {
      return `<div class="empty-state"><div class="empty-state-icon">📝</div><div class="empty-state-text">No exams found. Upload your exam timetable!</div></div>`;
    }

    const renderItem = (ev, isPast) => {
      const days = Events.daysUntil(ev.date);
      let urgency = '';
      if (!isPast) {
        if (days === 0)       urgency = '<span class="badge badge-exam pulse">TODAY</span>';
        else if (days === 1)  urgency = '<span class="badge badge-exam">Tomorrow</span>';
        else if (days <= 3)   urgency = `<span class="badge badge-exam">In ${days} days</span>`;
      }
      return `<div class="event-item ${isPast?'':'lift-hover'}" style="${isPast?'opacity:0.5':''}">
        <span class="event-dot exam"></span>
        <div style="flex:1">
          <div class="event-title">${ev.title}</div>
          <div class="event-date">${Events.formatDate(ev.date)}${ev.time ? ` · ${ev.time}` : ''}</div>
          ${ev.examType ? `<div class="event-meta">${ev.examType}</div>` : ''}
        </div>
        ${urgency}
      </div>`;
    };

    return `
      ${upcoming.length > 0 ? `
        <h4 style="margin-bottom:8px;color:var(--text-muted);font-size:0.8rem;text-transform:uppercase;letter-spacing:1px">UPCOMING</h4>
        <div style="display:flex;flex-direction:column;gap:6px;margin-bottom:16px">
          ${upcoming.map(e => renderItem(e, false)).join('')}
        </div>` : ''}
      ${past.length > 0 ? `
        <h4 style="margin-bottom:8px;color:var(--text-muted);font-size:0.8rem;text-transform:uppercase;letter-spacing:1px">PAST</h4>
        <div style="display:flex;flex-direction:column;gap:6px">
          ${past.map(e => renderItem(e, true)).join('')}
        </div>` : ''}`;
  },

  renderHolidayList() {
    const holidays = Events.getHolidays();
    const today = new Date().toISOString().slice(0,10);
    if (holidays.length === 0) {
      return `<div class="empty-state"><div class="empty-state-icon">🌿</div><div class="empty-state-text">No holidays found. Upload your holiday PDF!</div></div>`;
    }
    return `<div style="display:flex;flex-direction:column;gap:6px">
      ${holidays.map(ev => {
        const isPast = ev.date < today;
        return `<div class="event-item ${isPast?'':'lift-hover'}" style="${isPast?'opacity:0.55':''}">
          <span class="event-dot holiday"></span>
          <div style="flex:1">
            <div class="event-title">🌿 ${ev.title}</div>
            <div class="event-date">${Events.formatDate(ev.date)}</div>
          </div>
          ${!isPast ? `<span class="badge badge-holiday">in ${Events.daysUntil(ev.date)}d</span>` : ''}
        </div>`;
      }).join('')}
    </div>`;
  },

  renderFileManager() {
    return `
    <div style="display:flex;flex-direction:column;gap:20px">
      ${this._renderFileCard('almanac','📚 Academic Almanac', 'Stores permanently until you replace it.', 'almanac-upload', false)}
      ${this._renderFileCard('holiday','🌿 Holiday PDF', 'Stores permanently until you replace it.', 'holiday-upload', false)}
      ${this._renderFileCard('exam','📝 Exam Timetable', 'Replace whenever exams change.', 'exam-upload', true)}
    </div>`;
  },

  _renderFileCard(key, title, hint, inputId, replaceable) {
    return `
    <div class="card" id="file-card-${key}">
      <div class="card-header">
        <span class="card-title">${title}</span>
        <span id="file-status-${key}" class="badge badge-academic">Not uploaded</span>
      </div>
      <p style="font-size:0.82rem;color:var(--text-muted);margin-bottom:16px">${hint}</p>
      <div class="file-upload-area" id="drop-${key}">
        <input type="file" id="${inputId}" accept=".pdf" ${replaceable?'':''}/>
        <div class="file-upload-icon">📄</div>
        <div class="file-upload-text"><strong>Click to upload</strong> or drag & drop<br><span style="font-size:0.78rem">PDF files only</span></div>
      </div>
      ${key === 'exam' ? `
      <div class="form-group" style="margin-top:12px">
        <label class="form-label">Exam Type Label (optional)</label>
        <select class="form-control" id="exam-type-select">
          <option value="">Auto-detect</option>
          <option value="Mid 1">Mid 1</option>
          <option value="Mid 2">Mid 2</option>
          <option value="Mid 3">Mid 3</option>
          <option value="Semester Exam">Semester Exam</option>
          <option value="Practical">Practical Exam</option>
          <option value="Lab External">Lab External</option>
          <option value="Viva">Viva</option>
          <option value="Internal">Internal</option>
          <option value="Supplementary">Supplementary</option>
        </select>
      </div>` : ''}
      <div id="file-progress-${key}" class="hidden" style="margin-top:12px">
        <div class="progress-bar"><div class="progress-fill" id="file-progress-fill-${key}" style="width:0%"></div></div>
        <p id="file-progress-label-${key}" style="font-size:0.78rem;color:var(--text-muted);margin-top:4px">Processing...</p>
      </div>
      <div id="file-result-${key}" class="hidden" style="margin-top:8px;font-size:0.82rem;padding:8px 12px;border-radius:8px;background:var(--clr-holiday);color:var(--clr-holiday-text)"></div>
    </div>`;
  },

  renderSettings(user) {
    const isGoogleLinked = GoogleCal.isLinked;
    return `
    <div style="display:flex;flex-direction:column;gap:20px">

      <!-- Account -->
      <div class="card">
        <div class="card-header"><span class="card-title">👤 Account</span></div>
        <div style="display:flex;align-items:center;gap:16px;margin-bottom:16px">
          <div class="user-avatar" style="width:56px;height:56px;font-size:1.2rem">${user.name.split(' ').slice(0,2).map(w=>w[0]).join('').toUpperCase()}</div>
          <div>
            <div style="font-weight:700;font-size:1.05rem">${user.name}</div>
            <div style="color:var(--text-muted);font-size:0.85rem">${user.email}</div>
            <div style="color:var(--text-muted);font-size:0.82rem">${user.department} · ${user.branch} · ${user.semester} Semester${user.section?' · Sec '+user.section:''}</div>
          </div>
        </div>
        <button class="btn btn-danger btn-sm" id="logout-btn">🚪 Logout</button>
      </div>

      <!-- Appearance -->
      <div class="card">
        <div class="card-header"><span class="card-title">🎨 Appearance</span></div>
        <div style="display:flex;align-items:center;justify-content:space-between">
          <div>
            <div style="font-weight:600">Dark Mode</div>
            <div style="font-size:0.82rem;color:var(--text-muted)">Switch between light and dark theme</div>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" id="settings-theme-toggle"/>
            <span class="toggle-slider"></span>
          </label>
        </div>
      </div>

      <!-- Notifications -->
      <div class="card">
        <div class="card-header"><span class="card-title">🔔 Notifications</span></div>
        <p style="font-size:0.85rem;color:var(--text-muted);margin-bottom:12px">Enable browser notifications for exam reminders, holiday alerts, and birthday reminders.</p>
        <button class="btn btn-outline btn-sm" id="request-notif-btn">🔔 Enable Notifications</button>
        <div id="notif-status" style="font-size:0.8rem;color:var(--text-muted);margin-top:8px"></div>
      </div>

      <!-- Google Calendar -->
      <div class="card">
        <div class="card-header">
          <span class="card-title">📅 Google Calendar</span>
          ${isGoogleLinked ? '<span class="badge badge-holiday">✓ Connected</span>' : ''}
        </div>
        <p style="font-size:0.85rem;color:var(--text-muted);margin-bottom:12px">Sync all events to Google Calendar so notifications work even when the app is closed.</p>
        ${isGoogleLinked ? `
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn btn-primary btn-sm" id="gcal-sync-btn">🔄 Sync All Events</button>
            <button class="btn btn-ghost btn-sm" id="gcal-disconnect-btn">Disconnect</button>
          </div>
          <div id="gcal-sync-progress" class="hidden" style="margin-top:12px">
            <div class="progress-bar"><div class="progress-fill" id="gcal-progress-fill" style="width:0%"></div></div>
            <p id="gcal-progress-label" style="font-size:0.78rem;color:var(--text-muted);margin-top:4px">Syncing...</p>
          </div>` :
          `<button class="btn btn-primary btn-sm" id="gcal-connect-btn">🔗 Connect Google Calendar</button>`}
      </div>

      <!-- ICS Export -->
      <div class="card">
        <div class="card-header"><span class="card-title">🍎 Apple Calendar / ICS Export</span></div>
        <p style="font-size:0.85rem;color:var(--text-muted);margin-bottom:12px">Download ICS file and import into Apple Calendar or any calendar app.</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn btn-outline btn-sm" id="ics-all-btn">📥 All Events</button>
          <button class="btn btn-outline btn-sm" id="ics-exams-btn">📝 Exams Only</button>
          <button class="btn btn-outline btn-sm" id="ics-holidays-btn">🌿 Holidays Only</button>
        </div>
      </div>

    </div>`;
  },
};
