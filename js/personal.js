/**
 * personal.js — Birthday / Anniversary / Important Day management
 * All recurring events repeat every year automatically.
 */
import { Storage } from './storage.js';
import { showToast } from './app.js';

export const Personal = {

  async getAll() {
    return Storage.getAllPersonalEvents();
  },

  async add(ev) {
    const record = {
      id: `personal_${Date.now()}_${Math.random().toString(36).slice(2,7)}`,
      title: ev.title.trim(),
      name:  ev.name?.trim() || ev.title.trim(),
      date:  ev.date,          // stored as MM-DD (for recurring) or YYYY-MM-DD (one-time)
      type:  ev.type,          // 'birthday' | 'anniversary' | 'important'
      recurring: ev.recurring !== false,
      note:  ev.note || '',
      createdAt: Date.now(),
    };
    await Storage.savePersonalEvent(record);
    return record;
  },

  async delete(id) {
    await Storage.deletePersonalEvent(id);
  },

  async update(id, updates) {
    const all = await this.getAll();
    const existing = all.find(e => e.id === id);
    if (!existing) return;
    const updated = { ...existing, ...updates };
    await Storage.savePersonalEvent(updated);
    return updated;
  },

  /**
   * Normalize a date input to storage format
   * Recurring = MM-DD, one-time = YYYY-MM-DD
   */
  normalizeDate(dateStr, recurring) {
    if (!dateStr) return '';
    const parts = dateStr.split('-');
    if (recurring) {
      // Keep only MM-DD
      if (parts.length === 3) return `${parts[1]}-${parts[2]}`;
      return dateStr;
    }
    return dateStr; // YYYY-MM-DD
  },

  /**
   * Expand recurring events into actual dates for current year
   */
  expandForYear(events, year = new Date().getFullYear()) {
    const expanded = [];
    for (const ev of events) {
      if (ev.recurring !== false) {
        // date stored as MM-DD
        const [mo, day] = (ev.date || '01-01').split('-');
        const fullDate = `${year}-${String(mo).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
        expanded.push({ ...ev, date: fullDate, displayDate: fullDate });
      } else {
        expanded.push({ ...ev, displayDate: ev.date });
      }
    }
    return expanded;
  },

  /**
   * Render the "Add Personal Event" modal content
   */
  renderAddModal(type = 'birthday') {
    const titles = { birthday: '🎂 Add Birthday', anniversary: '❤️ Add Anniversary', important: '🚦 Add Important Day' };
    const nameLabelMap = { birthday: "Person's Name", anniversary: "Occasion Name", important: "Event Title" };
    const recurringLabel = { birthday: 'Repeat every year (Birthday)', anniversary: 'Repeat every year (Anniversary)', important: 'Repeat every year' };

    return `
    <div class="modal-header">
      <h3 class="modal-title">${titles[type] || '📅 Add Event'}</h3>
      <button class="btn btn-icon modal-close" id="close-personal-modal">✕</button>
    </div>
    <form id="personal-event-form">
      <input type="hidden" id="personal-type" value="${type}"/>
      <div class="form-group">
        <label class="form-label">${nameLabelMap[type] || 'Name'} *</label>
        <input class="form-control" id="personal-name" type="text" placeholder="Enter name..." required/>
      </div>
      <div class="form-group">
        <label class="form-label">Date *</label>
        <input class="form-control" id="personal-date" type="date" required/>
      </div>
      <div class="form-group">
        <label class="form-label">Note (optional)</label>
        <input class="form-control" id="personal-note" type="text" placeholder="Any extra details..."/>
      </div>
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:20px;">
        <label class="toggle-switch">
          <input type="checkbox" id="personal-recurring" checked/>
          <span class="toggle-slider"></span>
        </label>
        <span class="form-label" style="margin:0">${recurringLabel[type]}</span>
      </div>
      <button type="submit" class="btn btn-primary btn-block">✨ Save</button>
    </form>`;
  },

  /**
   * Render list of personal events (for Personal section)
   */
  renderList(events, type) {
    if (events.length === 0) {
      return `<div class="empty-state">
        <div class="empty-state-icon">${type === 'birthday' ? '🎂' : type === 'anniversary' ? '❤️' : '🚦'}</div>
        <div class="empty-state-text">No ${type}s added yet.<br>Click + to add one!</div>
      </div>`;
    }

    return events.map(ev => {
      const icon = { birthday:'🎂', anniversary:'❤️', important:'🚦' }[ev.type] || '📅';
      const daysLeft = this._daysUntilNextOccurrence(ev.date, ev.recurring !== false);
      const daysLabel = daysLeft === 0 ? '🎉 Today!' : daysLeft === 1 ? 'Tomorrow!' : `in ${daysLeft} days`;
      return `
      <div class="event-item lift-hover" data-id="${ev.id}">
        <span style="font-size:1.4rem;flex-shrink:0">${icon}</span>
        <div style="flex:1">
          <div class="event-title">${ev.name || ev.title}</div>
          <div class="event-date">${this._formatStored(ev.date, ev.recurring !== false)} ${ev.recurring !== false ? '(yearly)' : ''}</div>
          ${ev.note ? `<div class="event-meta">${ev.note}</div>` : ''}
        </div>
        <div style="text-align:right;flex-shrink:0">
          <div style="font-size:0.78rem;color:var(--clr-accent);font-weight:600">${daysLabel}</div>
          <button class="btn btn-sm btn-ghost delete-personal-btn" data-id="${ev.id}" style="margin-top:4px">🗑️</button>
        </div>
      </div>`;
    }).join('');
  },

  _daysUntilNextOccurrence(dateStr, recurring) {
    const today = new Date(); today.setHours(0,0,0,0);
    let target;
    if (recurring) {
      const [mo, day] = (dateStr || '01-01').split('-');
      target = new Date(today.getFullYear(), +mo - 1, +day);
      if (target < today) target.setFullYear(target.getFullYear() + 1);
    } else {
      target = new Date(dateStr + 'T00:00:00');
    }
    return Math.max(0, Math.round((target - today) / (1000*60*60*24)));
  },

  _formatStored(dateStr, recurring) {
    if (!dateStr) return '';
    if (recurring) {
      const [mo, day] = dateStr.split('-');
      const d = new Date(2000, +mo - 1, +day);
      return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long' });
    }
    const d = new Date(dateStr + 'T00:00:00');
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  },
};
