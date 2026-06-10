/**
 * search.js — Search and Filter Engine
 */
import { Events } from './events.js';

export const Search = {

  activeFilters: new Set(['exam','holiday','academic','birthday','anniversary','important']),
  currentQuery: '',

  /**
   * Run search + filter and return matching events
   */
  run(query = '', filters = null) {
    this.currentQuery  = query.trim().toLowerCase();
    if (filters) this.activeFilters = new Set(filters);

    let events = Events.getCache();

    // Apply type filter
    events = events.filter(ev => this.activeFilters.has(ev.type));

    // Apply text search
    if (this.currentQuery) {
      events = events.filter(ev =>
        ev.title.toLowerCase().includes(this.currentQuery) ||
        (ev.subject && ev.subject.toLowerCase().includes(this.currentQuery)) ||
        (ev.note    && ev.note.toLowerCase().includes(this.currentQuery)) ||
        (ev.date    && ev.date.includes(this.currentQuery))
      );
    }

    return events.sort((a,b) => a.date.localeCompare(b.date));
  },

  toggleFilter(type) {
    if (this.activeFilters.has(type)) this.activeFilters.delete(type);
    else                              this.activeFilters.add(type);
  },

  renderFilterBar() {
    const types = [
      { key: 'exam',        label: '📝 Exams',        cls: 'badge-exam' },
      { key: 'holiday',     label: '🌿 Holidays',     cls: 'badge-holiday' },
      { key: 'academic',    label: '📌 Academic',     cls: 'badge-academic' },
      { key: 'birthday',    label: '🎂 Birthdays',    cls: 'badge-personal' },
      { key: 'anniversary', label: '❤️ Anniversaries',cls: 'badge-personal' },
      { key: 'important',   label: '🚦 Important',   cls: 'badge-personal' },
    ];
    return `<div class="filter-pills">
      ${types.map(t => `
        <button class="pill ${this.activeFilters.has(t.key)?'active':''}" data-filter="${t.key}">
          ${t.label}
        </button>`).join('')}
    </div>`;
  },

  renderResults(events) {
    if (events.length === 0) {
      return `<div class="empty-state">
        <div class="empty-state-icon">🔍</div>
        <div class="empty-state-text">No events match your search.</div>
      </div>`;
    }

    return `<div style="display:flex;flex-direction:column;gap:8px">
      ${events.map(ev => `
        <div class="event-item lift-hover" data-id="${ev.id}">
          <span class="event-dot ${Events.typeClass(ev.type)}"></span>
          <div style="flex:1">
            <div class="event-title">${Events.typeIcon(ev.type)} ${ev.title}</div>
            <div class="event-date">${Events.formatDate(ev.date)}</div>
            ${ev.subject ? `<div class="event-meta">📚 ${ev.subject}</div>` : ''}
          </div>
          <span class="badge badge-${Events.typeClass(ev.type)}">${ev.type}</span>
        </div>`).join('')}
    </div>`;
  },
};
