/**
 * ics-export.js — ICS file generator (RFC 5545)
 * Generates .ics files for Apple Calendar import
 * Supports one-time and recurring events with custom alarms
 */

export const IcsExport = {

  /**
   * Generate and download ICS for an array of events
   */
  download(events, filename = 'AcadMe-Calendar.ics') {
    const ics = this.generate(events);
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  },

  /**
   * Generate ICS string from events array
   */
  generate(events) {
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//AcadMe//Academic Calendar//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'X-WR-CALNAME:AcadMe Academic Calendar',
      'X-WR-TIMEZONE:Asia/Kolkata',
    ];

    for (const ev of events) {
      lines.push(...this._eventToVEvent(ev));
    }

    lines.push('END:VCALENDAR');
    return lines.join('\r\n');
  },

  _eventToVEvent(ev) {
    const uid   = `${ev.id}@acadme.app`;
    const now   = this._formatNow();
    const dtstart = this._formatDate(ev.date);
    const dtend   = this._formatDateEnd(ev.date);

    const typeLabel = { exam:'Exam 📝', holiday:'Holiday 🌿', academic:'Academic 📌', birthday:'Birthday 🎂', anniversary:'Anniversary ❤️', important:'Important 🚦' };
    const summary   = this._escape(`${typeLabel[ev.type] || ''} ${ev.title}`);
    const desc      = this._escape(ev.note || ev.subject || ev.title || '');
    const category  = (ev.type || 'academic').toUpperCase();

    const lines = [
      'BEGIN:VEVENT',
      `UID:${uid}`,
      `DTSTAMP:${now}`,
      `DTSTART;VALUE=DATE:${dtstart}`,
      `DTEND;VALUE=DATE:${dtend}`,
      `SUMMARY:${summary}`,
      `DESCRIPTION:${desc}`,
      `CATEGORIES:${category}`,
    ];

    // Add alarms (reminders)
    const alarms = this._getAlarms(ev);
    for (const alarm of alarms) {
      lines.push(...this._makeAlarm(alarm.trigger, alarm.description));
    }

    // Recurring yearly for birthdays/anniversaries
    if (ev.recurring !== false && (ev.type === 'birthday' || ev.type === 'anniversary')) {
      lines.push('RRULE:FREQ=YEARLY');
    }

    lines.push('END:VEVENT');
    return lines;
  },

  _getAlarms(ev) {
    switch (ev.type) {
      case 'exam':
        return [
          { trigger: '-P3D',  description: `3 days until ${ev.subject || ev.title} exam` },
          { trigger: '-P1D',  description: `Tomorrow: ${ev.subject || ev.title} exam` },
          { trigger: '-PT2H', description: `2 hours until ${ev.subject || ev.title} exam` },
        ];
      case 'holiday':
        return [{ trigger: '-P2D', description: `Holiday in 2 days: ${ev.title}` }];
      case 'birthday':
        return [{ trigger: '-P1DT6H', description: `Tomorrow is ${ev.name || ev.title}'s birthday! 🎂` }];
      case 'anniversary':
        return [{ trigger: '-P1D', description: `Anniversary tomorrow: ${ev.name || ev.title} ❤️` }];
      default:
        return [{ trigger: '-P1D', description: `Tomorrow: ${ev.title}` }];
    }
  },

  _makeAlarm(trigger, description) {
    return [
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `TRIGGER:${trigger}`,
      `DESCRIPTION:${this._escape(description)}`,
      'END:VALARM',
    ];
  },

  _formatDate(dateStr) {
    // YYYY-MM-DD → YYYYMMDD
    return (dateStr || '').replace(/-/g, '');
  },

  _formatDateEnd(dateStr) {
    // All-day events: DTEND = day after
    const d = new Date(dateStr + 'T00:00:00');
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0,10).replace(/-/g,'');
  },

  _formatNow() {
    return new Date().toISOString().replace(/[-:]/g,'').slice(0,15) + 'Z';
  },

  _escape(str) {
    return String(str || '').replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/\n/g,'\\n');
  },

  /**
   * Export specific categories
   */
  downloadExams(events)    { this.download(events.filter(e=>e.type==='exam'),    'AcadMe-Exams.ics'); },
  downloadHolidays(events) { this.download(events.filter(e=>e.type==='holiday'), 'AcadMe-Holidays.ics'); },
  downloadAll(events)      { this.download(events, 'AcadMe-All-Events.ics'); },
};
