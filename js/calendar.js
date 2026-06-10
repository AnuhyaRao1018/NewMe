/**
 * calendar.js — Calendar Rendering Engine
 * Supports: Monthly | Weekly | Daily | Agenda views
 * Multiple events per cell — all shown, never overwritten.
 */
import { Events } from './events.js';

const DAYS_SHORT = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];

export const Calendar = {

  currentView: 'month',
  currentDate: new Date(),

  init(containerId) {
    this.container = document.getElementById(containerId);
    this.render();
  },

  setView(view) {
    this.currentView = view;
    this.render();
  },

  navigate(dir) {
    const d = this.currentDate;
    switch (this.currentView) {
      case 'month':
        this.currentDate = new Date(d.getFullYear(), d.getMonth() + dir, 1);
        break;
      case 'week':
        this.currentDate = new Date(d.getTime() + dir * 7 * 86400000);
        break;
      case 'day':
        this.currentDate = new Date(d.getTime() + dir * 86400000);
        break;
      case 'agenda':
        this.currentDate = new Date(d.getFullYear(), d.getMonth() + dir, 1);
        break;
    }
    this.render();
  },

  goToday() {
    this.currentDate = new Date();
    this.render();
  },

  render() {
    if (!this.container) return;
    const allEvents = Events.getCache();

    let html = this._renderToolbar();
    switch (this.currentView) {
      case 'month':  html += this._renderMonth(allEvents); break;
      case 'week':   html += this._renderWeek(allEvents);  break;
      case 'day':    html += this._renderDay(allEvents);   break;
      case 'agenda': html += this._renderAgenda(allEvents); break;
    }

    this.container.innerHTML = html;
    this._attachListeners();
  },

  _renderToolbar() {
    const d = this.currentDate;
    let title = '';
    switch (this.currentView) {
      case 'month':  title = `${MONTHS[d.getMonth()]} ${d.getFullYear()}`; break;
      case 'week':   title = `Week of ${this._dateStr(this._weekStart(d))} – ${this._dateStr(this._weekEnd(d))}`; break;
      case 'day':    title = `${DAYS_SHORT[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; break;
      case 'agenda': title = `${MONTHS[d.getMonth()]} ${d.getFullYear()} — Agenda`; break;
    }
    return `
    <div class="calendar-toolbar">
      <button class="cal-nav-btn" id="cal-prev">‹</button>
      <button class="btn btn-ghost btn-sm" id="cal-today" style="font-size:0.78rem">Today</button>
      <button class="cal-nav-btn" id="cal-next">›</button>
      <span class="cal-title">${title}</span>
      <div class="view-switcher">
        ${['month','week','day','agenda'].map(v => `
          <button class="view-btn ${this.currentView===v?'active':''}" data-view="${v}">
            ${v.charAt(0).toUpperCase()+v.slice(1)}
          </button>`).join('')}
      </div>
    </div>`;
  },

  /* ────────────────── MONTHLY VIEW ────────────────── */
  _renderMonth(allEvents) {
    const d = this.currentDate;
    const year = d.getFullYear(), month = d.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysInPrevMonth = new Date(year, month, 0).getDate();
    const today = new Date().toISOString().slice(0,10);

    const grouped = Events.groupByDate(allEvents);

    let html = '<div class="month-grid">';
    // Day headers
    DAYS_SHORT.forEach(d => { html += `<div class="day-header">${d}</div>`; });

    // Fill prev month
    for (let i = firstDay - 1; i >= 0; i--) {
      const dt = `${year}-${String(month).padStart(2,'0')}-${String(daysInPrevMonth-i).padStart(2,'0')}`;
      html += this._renderDayCell(daysInPrevMonth - i, dt, grouped[dt] || [], true);
    }

    // Current month
    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${year}-${String(month+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
      const isToday = dateStr === today;
      const isWeekend = [0,6].includes(new Date(dateStr).getDay());
      html += this._renderDayCell(day, dateStr, grouped[dateStr] || [], false, isToday, isWeekend);
    }

    // Fill next month
    const totalCells = Math.ceil((firstDay + daysInMonth) / 7) * 7;
    const remaining  = totalCells - firstDay - daysInMonth;
    for (let day = 1; day <= remaining; day++) {
      const dt = `${year}-${String(month+2).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
      html += this._renderDayCell(day, dt, grouped[dt] || [], true);
    }

    html += '</div>';
    return html;
  },

  _renderDayCell(dayNum, dateStr, events, otherMonth, isToday=false, isWeekend=false) {
    const classes = ['day-cell', otherMonth?'other-month':'', isToday?'today':'', isWeekend?'weekend':''].filter(Boolean).join(' ');
    const maxVisible = 3;
    const visible = events.slice(0, maxVisible);
    const more    = events.length - maxVisible;

    return `<div class="${classes}" data-date="${dateStr}">
      <div class="day-number">${dayNum}</div>
      <div class="day-events">
        ${visible.map(ev => `
          <div class="day-event-chip ${Events.typeClass(ev.type)}" title="${ev.title}" data-id="${ev.id}">
            ${Events.typeIcon(ev.type)} ${ev.title.slice(0,18)}${ev.title.length>18?'…':''}
          </div>`).join('')}
        ${more > 0 ? `<div class="more-events" data-date="${dateStr}">+${more} more</div>` : ''}
      </div>
    </div>`;
  },

  /* ────────────────── WEEKLY VIEW ────────────────── */
  _renderWeek(allEvents) {
    const start = this._weekStart(this.currentDate);
    const days  = Array.from({length:7}, (_,i) => { const d=new Date(start); d.setDate(d.getDate()+i); return d; });
    const today = new Date().toISOString().slice(0,10);
    const grouped = Events.groupByDate(allEvents);

    let html = '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse">';
    // Header
    html += '<tr><th style="width:60px;background:var(--surface-2);padding:8px;border:1px solid var(--border-color)"></th>';
    for (const day of days) {
      const ds = day.toISOString().slice(0,10);
      const isTd = ds === today;
      html += `<th class="${isTd?'week-day-header today':'week-day-header'}" style="border:1px solid var(--border-color);padding:8px;min-width:120px">
        <div class="day-name">${DAYS_SHORT[day.getDay()]}</div>
        <div class="day-num ${isTd?'glow-accent':''}">${day.getDate()}</div>
      </th>`;
    }
    html += '</tr>';

    // All-day events row
    html += '<tr><td style="font-size:0.65rem;color:var(--text-muted);padding:4px 8px;background:var(--surface-2);border:1px solid var(--border-color)">All day</td>';
    for (const day of days) {
      const ds = day.toISOString().slice(0,10);
      const evs = grouped[ds] || [];
      html += `<td style="border:1px solid var(--border-color);padding:4px;vertical-align:top">
        ${evs.map(ev=>`<div class="day-event-chip ${Events.typeClass(ev.type)}" style="margin-bottom:2px" title="${ev.title}">
          ${Events.typeIcon(ev.type)} ${ev.title.slice(0,16)}${ev.title.length>16?'…':''}
        </div>`).join('')}
      </td>`;
    }
    html += '</tr></table></div>';
    return html;
  },

  /* ────────────────── DAILY VIEW ────────────────── */
  _renderDay(allEvents) {
    const dateStr = this.currentDate.toISOString().slice(0,10);
    const events  = allEvents.filter(ev => ev.date === dateStr);
    const weekday = DAYS_SHORT[this.currentDate.getDay()];
    const fullDate = `${this.currentDate.getDate()} ${MONTHS[this.currentDate.getMonth()]} ${this.currentDate.getFullYear()}`;

    let html = `<div class="day-view-container">
      <div class="day-view-header">
        <div class="day-view-date">${fullDate}</div>
        <div class="day-view-weekday">${weekday}</div>
      </div>`;

    if (events.length === 0) {
      html += `<div class="empty-state"><div class="empty-state-icon">🌸</div><div class="empty-state-text">No events today. Enjoy your free day!</div></div>`;
    } else {
      html += '<div class="day-view-events">';
      for (const ev of events) {
        html += `<div class="day-view-event ${Events.typeClass(ev.type)}">
          <div class="day-event-icon">${Events.typeIcon(ev.type)}</div>
          <div>
            <div class="day-event-title">${ev.title}</div>
            ${ev.subject ? `<div class="day-event-detail">📚 ${ev.subject}</div>` : ''}
            ${ev.time    ? `<div class="day-event-detail">⏰ ${ev.time}</div>` : ''}
            ${ev.semType ? `<div class="day-event-detail">📋 ${ev.semType} semester</div>` : ''}
            ${ev.note    ? `<div class="day-event-detail">📝 ${ev.note}</div>` : ''}
          </div>
        </div>`;
      }
      html += '</div>';
    }

    html += '</div>';
    return html;
  },

  /* ────────────────── AGENDA VIEW ────────────────── */
  _renderAgenda(allEvents) {
    const d = this.currentDate;
    const start = new Date(d.getFullYear(), d.getMonth(), 1);
    const end   = new Date(d.getFullYear(), d.getMonth() + 1, 0);
    const startStr = start.toISOString().slice(0,10);
    const endStr   = end.toISOString().slice(0,10);

    const events  = allEvents.filter(ev => ev.date >= startStr && ev.date <= endStr)
                             .sort((a,b) => a.date.localeCompare(b.date));

    if (events.length === 0) {
      return '<div class="agenda-container"><div class="empty-state"><div class="empty-state-icon">📅</div><div class="empty-state-text">No events this month.</div></div></div>';
    }

    // Group by date
    const grouped = {};
    for (const ev of events) {
      if (!grouped[ev.date]) grouped[ev.date] = [];
      grouped[ev.date].push(ev);
    }

    let html = '<div class="agenda-container">';
    for (const [dateStr, dayEvents] of Object.entries(grouped)) {
      const dt = new Date(dateStr + 'T00:00:00');
      html += `
      <div class="agenda-group">
        <div class="agenda-date-header">
          <div class="agenda-date-number">${dt.getDate()}</div>
          <div class="agenda-date-info">
            <div class="agenda-date-weekday">${DAYS_SHORT[dt.getDay()]}</div>
            <div class="agenda-date-month">${MONTHS[dt.getMonth()]} ${dt.getFullYear()}</div>
          </div>
        </div>
        <div class="agenda-events-list">
          ${dayEvents.map(ev => `
            <div class="agenda-event-row" data-id="${ev.id}">
              <div class="agenda-event-color" style="background:${this._typeColor(ev.type)}"></div>
              <span class="agenda-event-type">${Events.typeIcon(ev.type)}</span>
              <span class="agenda-event-title">${ev.title}</span>
              <span class="badge badge-${Events.typeClass(ev.type)}">${ev.type}</span>
            </div>`).join('')}
        </div>
      </div>`;
    }
    html += '</div>';
    return html;
  },

  _typeColor(type) {
    const map = { exam:'#E07070', holiday:'#4CAF50', academic:'#C8A000', birthday:'#7C4DFF', anniversary:'#E91E63', important:'#FF5722' };
    return map[type] || '#9B82B0';
  },

  /* ────────────────── Event Listeners ────────────────── */
  _attachListeners() {
    const prev = document.getElementById('cal-prev');
    const next = document.getElementById('cal-next');
    const today= document.getElementById('cal-today');

    if (prev)  prev.addEventListener('click', () => this.navigate(-1));
    if (next)  next.addEventListener('click', () => this.navigate(1));
    if (today) today.addEventListener('click', () => this.goToday());

    document.querySelectorAll('.view-btn').forEach(btn => {
      btn.addEventListener('click', () => this.setView(btn.dataset.view));
    });

    // Day cell click → show popup
    document.querySelectorAll('.day-cell').forEach(cell => {
      cell.addEventListener('click', (e) => {
        if (e.target.closest('.day-event-chip, .more-events')) return;
        this._showDayPopup(cell.dataset.date, cell);
      });
    });

    document.querySelectorAll('.more-events').forEach(el => {
      el.addEventListener('click', () => {
        this._showDayPopup(el.dataset.date, el);
      });
    });
  },

  _showDayPopup(dateStr, anchor) {
    // Remove any existing popup
    document.querySelectorAll('.day-popup').forEach(p => p.remove());

    const events = Events.getForDate(dateStr);
    if (events.length === 0) return;

    const dt = new Date(dateStr + 'T00:00:00');
    const popup = document.createElement('div');
    popup.className = 'day-popup';
    popup.innerHTML = `
      <button class="popup-close btn btn-icon" style="position:absolute;top:8px;right:8px">✕</button>
      <div class="popup-date">${dt.getDate()} ${MONTHS[dt.getMonth()]} ${dt.getFullYear()}</div>
      <div style="display:flex;flex-direction:column;gap:6px">
        ${events.map(ev => `
          <div class="agenda-event-row" style="border-radius:6px">
            <div class="agenda-event-color" style="background:${this._typeColor(ev.type)}"></div>
            <span>${Events.typeIcon(ev.type)}</span>
            <span class="agenda-event-title">${ev.title}</span>
          </div>`).join('')}
      </div>`;

    document.body.appendChild(popup);

    // Position near click
    const rect = anchor.getBoundingClientRect();
    let top  = rect.bottom + 8;
    let left = rect.left;
    if (left + 300 > window.innerWidth) left = window.innerWidth - 320;
    if (top  + 200 > window.innerHeight) top = rect.top - 220;
    popup.style.top  = `${top}px`;
    popup.style.left = `${left}px`;

    popup.querySelector('.popup-close').addEventListener('click', () => popup.remove());
    document.addEventListener('click', (e) => { if (!popup.contains(e.target)) popup.remove(); }, { once: true });
  },

  /* ────────────────── Utilities ────────────────── */
  _weekStart(d) {
    const day = new Date(d);
    day.setDate(d.getDate() - d.getDay());
    return day;
  },
  _weekEnd(d) {
    const day = new Date(d);
    day.setDate(d.getDate() + (6 - d.getDay()));
    return day;
  },
  _dateStr(d) {
    return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0,3)}`;
  },
};
