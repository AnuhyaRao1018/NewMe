/**
 * holiday-parser.js — Holiday PDF Parser
 * Extracts holiday name + date pairs from holiday lists.
 * Handles tables, lists, and mixed formats.
 */
import { PdfEngine } from './pdf-engine.js';

const MONTH_MAP = {
  jan:1,january:1,feb:2,february:2,mar:3,march:3,
  apr:4,april:4,may:5,jun:6,june:6,jul:7,july:7,
  aug:8,august:8,sep:9,september:9,oct:10,october:10,
  nov:11,november:11,dec:12,december:12
};

export const HolidayParser = {

  parse(pages) {
    const events = [];
    let idCounter = 0;
    const makeId = () => `holiday_${++idCounter}_${Date.now()}`;

    // Try table-based parsing first
    const allRows = PdfEngine.getAllRows(pages);
    const tableEvents = this._parseTable(allRows, makeId);
    events.push(...tableEvents);

    // Fallback to raw text
    if (events.length < 2) {
      const text = PdfEngine.getAllText(pages);
      const textEvents = this._parseRawText(text, makeId);
      for (const ev of textEvents) {
        if (!events.find(e => e.date === ev.date)) events.push(ev);
      }
    }

    console.log(`[Holiday Parser] Extracted ${events.length} holidays`);
    return events;
  },

  _parseTable(rows, makeId) {
    const events = [];

    // Detect header row to find date and name column indices
    let nameCol = 1, dateCol = 0;
    for (const row of rows.slice(0, 10)) {
      const lc = row.cells.map(c => c.toLowerCase());
      const dIdx = lc.findIndex(c => c.includes('date') || c.includes('day'));
      const nIdx = lc.findIndex(c => c.includes('holiday') || c.includes('occasion') || c.includes('event') || c.includes('description'));
      if (dIdx !== -1) dateCol = dIdx;
      if (nIdx !== -1) nameCol = nIdx;
      if (dIdx !== -1 || nIdx !== -1) break;
    }

    for (const row of rows) {
      if (row.cells.length < 2) continue;
      const cells = row.cells;

      // Try name and date from detected columns
      let name = cells[nameCol] || '';
      let dateText = cells[dateCol] || '';

      // Skip header rows
      if (this._isHeader(name) || this._isHeader(dateText)) continue;
      if (name.length < 3 && dateText.length < 3) continue;

      // Sometimes date and name are swapped — check
      if (!this._hasDate(dateText) && this._hasDate(name)) {
        [name, dateText] = [dateText, name];
      }

      // Try all cells for dates if still not found
      if (!this._hasDate(dateText)) {
        for (const cell of cells) {
          if (this._hasDate(cell)) { dateText = cell; break; }
        }
      }
      // Name = longest non-date cell
      if (!name || name.length < 3) {
        name = cells.filter(c => !this._hasDate(c) && c.length > 3).sort((a,b) => b.length - a.length)[0] || '';
      }

      if (!name || !dateText) continue;

      const dates = this._extractDates(dateText);
      for (const date of dates) {
        events.push({
          id: makeId(),
          title: this._cleanName(name),
          date,
          type: 'holiday',
          source: 'holiday',
          allDay: true,
        });
      }
    }

    return events;
  },

  _parseRawText(text, makeId) {
    const events = [];
    const lines = text.split(/\n/).map(l => l.trim()).filter(l => l.length > 4);

    for (const line of lines) {
      if (this._isHeader(line)) continue;
      const dates = this._extractDates(line);
      if (dates.length === 0) continue;

      // Strip date patterns to get the holiday name
      let name = line
        .replace(/\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4}/g, '')
        .replace(/\d{1,2}\s+\w{3,9}\s*,?\s*\d{4}/gi, '')
        .replace(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/gi, '')
        .replace(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*/gi, '')
        .replace(/\d+/g, '')
        .replace(/[\/\-\.,:;()\[\]]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      if (name.length < 3) continue;

      for (const date of dates) {
        events.push({
          id: makeId(),
          title: this._cleanName(name),
          date,
          type: 'holiday',
          source: 'holiday',
          allDay: true,
        });
      }
    }

    return events;
  },

  _hasDate(text) {
    return /\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4}/.test(text) ||
           /\d{1,2}\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(text);
  },

  _extractDates(text) {
    const dates = [];

    // DD-MM-YYYY
    const p1 = /\b(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})\b/g;
    let m;
    while ((m = p1.exec(text)) !== null) {
      const d = this._buildDate(+m[1], +m[2], m[3]);
      if (d) dates.push(d);
    }

    // DD Month YYYY
    const p2 = /\b(\d{1,2})\s+(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s*,?\s*(\d{4})\b/gi;
    while ((m = p2.exec(text)) !== null) {
      const mo = MONTH_MAP[m[2].toLowerCase().slice(0,3)];
      if (!mo) continue;
      const d = this._buildDate(+m[1], mo, m[3]);
      if (d) dates.push(d);
    }

    return [...new Set(dates)]; // deduplicate
  },

  _buildDate(day, month, yearStr) {
    let year = +yearStr;
    if (year < 100) year += 2000;
    if (year < 2020 || year > 2040) return null; // sanity check
    if (month < 1 || month > 12) return null;
    if (day < 1 || day > 31) return null;
    const date = new Date(year, month - 1, day);
    if (isNaN(date.getTime())) return null;
    return `${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
  },

  _isHeader(text) {
    const lc = text.toLowerCase();
    return lc.includes('s.no') || lc.includes('sl.no') || lc.includes('sr.no') ||
           (lc.includes('date') && lc.includes('holiday') && text.length < 50) ||
           lc === 'date' || lc === 'day' || lc === 'holiday' || lc === 'occasion';
  },

  _cleanName(name) {
    return name.replace(/^\d+[\.\)]\s*/, '').replace(/\s+/g, ' ').trim();
  },
};
