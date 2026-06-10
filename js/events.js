/**
 * events.js — Event Store + CRUD + Classification
 * Manages all calendar events (academic, exam, holiday, personal)
 * Multiple events per day are fully preserved — never overwritten.
 */
import { Storage } from './storage.js';

export const Events = {
  _cache: null,

  async loadAll() {
    const academic = await Storage.getAllEvents();
    const personal = await Storage.getAllPersonalEvents();
    this._cache = [...academic, ...this._expandPersonalToYear(personal)];
    return this._cache;
  },

  getCache() { return this._cache || []; },

  async invalidate() {
    this._cache = null;
    return this.loadAll();
  },

  /**
   * Get all events for a specific date (YYYY-MM-DD)
   * Returns ALL events — never filters to just one
   */
  getForDate(dateStr) {
    return this.getCache().filter(ev => ev.date === dateStr);
  },

  /**
   * Get all events in a date range [start, end] inclusive
   */
  getForRange(startStr, endStr) {
    return this.getCache().filter(ev => ev.date >= startStr && ev.date <= endStr);
  },

  /**
   * Get events grouped by date (for calendar rendering)
   */
  groupByDate(events) {
    const map = {};
    for (const ev of events) {
      if (!map[ev.date]) map[ev.date] = [];
      map[ev.date].push(ev);
    }
    return map;
  },

  /**
   * Get upcoming events from today, sorted by date
   */
  getUpcoming(limit = 20) {
    const today = this._today();
    return this.getCache()
      .filter(ev => ev.date >= today)
      .sort((a,b) => a.date.localeCompare(b.date))
      .slice(0, limit);
  },

  /**
   * Get events of specific types
   */
  getByType(type) {
    return this.getCache().filter(ev => ev.type === type);
  },

  getExams()    { return this.getByType('exam').sort((a,b)=>a.date.localeCompare(b.date)); },
  getHolidays() { return this.getByType('holiday').sort((a,b)=>a.date.localeCompare(b.date)); },
  getAcademic() { return this.getByType('academic').sort((a,b)=>a.date.localeCompare(b.date)); },
  getPersonal() { return this.getByType('birthday').concat(this.getByType('anniversary')).concat(this.getByType('important')); },

  /**
   * Get monthly summary
   */
  getMonthlySummary(year, month) {
    const events = this.getCache().filter(ev => {
      const d = new Date(ev.date);
      return d.getFullYear() === year && d.getMonth() + 1 === month;
    });
    return {
      exams:      events.filter(e => e.type === 'exam').length,
      holidays:   events.filter(e => e.type === 'holiday').length,
      academic:   events.filter(e => e.type === 'academic').length,
      birthdays:  events.filter(e => e.type === 'birthday').length,
      anniversaries: events.filter(e => e.type === 'anniversary').length,
      total: events.length,
    };
  },

  /**
   * Save a batch of events (from PDF parsing)
   */
  async saveBatch(events, source) {
    // Clear existing events from this source
    await Storage.clearEventsBySource(source);
    // Save all new events
    await Storage.saveEvents(events);
    await this.invalidate();
  },

  /**
   * Delete a single event
   */
  async deleteEvent(id, isPersonal = false) {
    if (isPersonal) await Storage.deletePersonalEvent(id);
    else            await Storage.deleteEvent(id);
    await this.invalidate();
  },

  /**
   * Search events by query string
   */
  search(query) {
    const lc = query.toLowerCase();
    return this.getCache().filter(ev =>
      ev.title.toLowerCase().includes(lc) ||
      (ev.subject && ev.subject.toLowerCase().includes(lc)) ||
      (ev.type && ev.type.toLowerCase().includes(lc))
    );
  },

  /**
   * Expand recurring personal events to current + next year
   */
  _expandPersonalToYear(personalEvents) {
    const expanded = [];
    const currentYear = new Date().getFullYear();
    const years = [currentYear - 1, currentYear, currentYear + 1];

    for (const ev of personalEvents) {
      if (!ev.date) continue;
      const [, mo, day] = ev.date.split('-');

      if (ev.recurring !== false) {
        for (const y of years) {
          const date = `${y}-${mo}-${day}`;
          expanded.push({ ...ev, id: `${ev.id}_${y}`, date, originalId: ev.id });
        }
      } else {
        expanded.push(ev);
      }
    }
    return expanded;
  },

  _today() {
    return new Date().toISOString().slice(0, 10);
  },

  /**
   * Format date for display: "10 Jun 2025"
   */
  formatDate(dateStr) {
    if (!dateStr) return '';
    const d = new Date(dateStr + 'T00:00:00');
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  },

  formatDateShort(dateStr) {
    if (!dateStr) return '';
    const d = new Date(dateStr + 'T00:00:00');
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  },

  /**
   * Days until a given date from today
   */
  daysUntil(dateStr) {
    const today = new Date(); today.setHours(0,0,0,0);
    const target = new Date(dateStr + 'T00:00:00');
    return Math.round((target - today) / (1000*60*60*24));
  },

  /**
   * Event type → CSS class
   */
  typeClass(type) {
    const map = { exam:'exam', holiday:'holiday', academic:'academic', birthday:'personal', anniversary:'personal', important:'personal' };
    return map[type] || 'academic';
  },

  /**
   * Event type → emoji icon
   */
  typeIcon(type) {
    const map = { exam:'📝', holiday:'🌿', academic:'📌', birthday:'🎂', anniversary:'❤️', important:'🚦' };
    return map[type] || '📅';
  },
};
