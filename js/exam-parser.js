/**
 * exam-parser.js — Exam Timetable PDF Parser
 * Handles: Mid 1, Mid 2, Semester Exams, Practicals, Lab Externals, etc.
 * Also performs gap analysis between consecutive exams.
 */
import { PdfEngine } from './pdf-engine.js';

const MONTH_MAP = {
  jan:1,january:1,feb:2,february:2,mar:3,march:3,
  apr:4,april:4,may:5,jun:6,june:6,jul:7,july:7,
  aug:8,august:8,sep:9,september:9,oct:10,october:10,
  nov:11,november:11,dec:12,december:12
};

const EXAM_TYPE_MAP = {
  'mid 1': 'Mid 1', 'mid-1': 'Mid 1', 'mid1': 'Mid 1', 'midterm 1': 'Mid 1',
  'mid 2': 'Mid 2', 'mid-2': 'Mid 2', 'mid2': 'Mid 2', 'midterm 2': 'Mid 2',
  'mid 3': 'Mid 3', 'semester exam': 'Semester Exam', 'end sem': 'Semester Exam',
  'practical': 'Practical', 'lab external': 'Lab External', 'viva': 'Viva',
  'internal': 'Internal', 'supplementary': 'Supplementary', 'supply': 'Supplementary',
};

export const ExamParser = {

  /**
   * Parse exam timetable PDF pages
   * @param {Array} pages - PdfEngine output
   * @param {string} examLabel - e.g. "Mid 1", "Semester Exam" (user-provided label)
   * @returns {{ events: Array, gaps: Array }}
   */
  parse(pages, examLabel = '') {
    const events = [];
    let idCounter = 0;
    const makeId = () => `exam_${++idCounter}_${Date.now()}`;

    // Detect exam type from content if not given
    const fullText = PdfEngine.getAllText(pages);
    const detectedType = examLabel || this._detectExamType(fullText);

    // Table parsing
    const allRows = PdfEngine.getAllRows(pages);
    const colMap = this._detectColumns(allRows);

    for (const row of allRows) {
      if (row.cells.length < 2) continue;
      if (this._isHeaderRow(row.cells)) continue;

      const date    = this._extractDate(row, colMap);
      const subject = this._extractSubject(row, colMap);
      const time    = this._extractTime(row, colMap);

      if (!date || !subject) continue;

      events.push({
        id: makeId(),
        title: `${detectedType}: ${subject}`,
        date,
        type: 'exam',
        examType: detectedType,
        subject,
        time: time || '',
        source: 'exam',
        allDay: !time,
      });
    }

    // Fallback: raw text
    if (events.length === 0) {
      const textEvents = this._parseRawText(fullText, detectedType, makeId);
      events.push(...textEvents);
    }

    // Deduplicate by date+subject
    const unique = [];
    for (const ev of events) {
      if (!unique.find(e => e.date === ev.date && e.subject === ev.subject)) {
        unique.push(ev);
      }
    }

    // Sort by date
    unique.sort((a, b) => a.date.localeCompare(b.date));

    // Compute gaps
    const gaps = this._computeGaps(unique);

    console.log(`[Exam Parser] Extracted ${unique.length} exams, ${gaps.length} gaps`);
    return { events: unique, gaps };
  },

  _detectExamType(text) {
    const lc = text.toLowerCase();
    for (const [key, label] of Object.entries(EXAM_TYPE_MAP)) {
      if (lc.includes(key)) return label;
    }
    return 'Exam';
  },

  _detectColumns(rows) {
    const map = { date: 0, subject: 1, time: -1, code: -1 };
    for (const row of rows.slice(0, 15)) {
      const lc = row.cells.map(c => c.toLowerCase());
      const dIdx = lc.findIndex(c => c.includes('date') || c.includes('day'));
      const sIdx = lc.findIndex(c => c.includes('subject') || c.includes('paper') || c.includes('course') || c.includes('name'));
      const tIdx = lc.findIndex(c => c.includes('time') || c.includes('session') || c.includes('forenoon') || c.includes('afternoon'));
      const cIdx = lc.findIndex(c => c.includes('code') || c.includes('course code'));
      if (dIdx !== -1) { map.date = dIdx; break; }
      if (sIdx !== -1) { map.subject = sIdx; }
      if (tIdx !== -1) { map.time = tIdx; }
      if (cIdx !== -1) { map.code = cIdx; }
    }
    return map;
  },

  _isHeaderRow(cells) {
    const text = cells.join(' ').toLowerCase();
    return text.includes('s.no') || text.includes('sl.no') ||
           (text.includes('date') && text.includes('subject') && text.length < 120) ||
           cells.every(c => /^(date|day|subject|paper|course|time|session|code|s\.?no\.?|sl\.?no\.?|venue|hall)$/i.test(c.trim()));
  },

  _extractDate(row, colMap) {
    // Try mapped column
    let text = row.cells[colMap.date] || '';
    let d = this._parseDate(text);
    if (d) return d;

    // Scan all cells
    for (const cell of row.cells) {
      d = this._parseDate(cell);
      if (d) return d;
    }
    return null;
  },

  _extractSubject(row, colMap) {
    let s = row.cells[colMap.subject] || '';
    if (s.length > 3 && !this._hasDate(s)) return this._clean(s);

    // Find longest non-date, non-number cell
    const candidates = row.cells.filter(c => c.length > 3 && !this._hasDate(c) && !/^\d+$/.test(c));
    if (candidates.length > 0) return this._clean(candidates.sort((a,b) => b.length - a.length)[0]);
    return '';
  },

  _extractTime(row, colMap) {
    if (colMap.time !== -1 && row.cells[colMap.time]) return row.cells[colMap.time];
    const timePattern = /\b(\d{1,2}:\d{2}\s*(?:AM|PM|am|pm)?)\b/;
    for (const cell of row.cells) {
      const m = cell.match(timePattern);
      if (m) return m[0];
    }
    return '';
  },

  _parseRawText(text, examType, makeId) {
    const events = [];
    const lines = text.split(/\n/).map(l => l.trim()).filter(l => l.length > 4);

    for (const line of lines) {
      if (this._isHeaderRow([line])) continue;
      const date = this._parseDate(line);
      if (!date) continue;

      let subject = line
        .replace(/\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4}/g, '')
        .replace(/\d{1,2}\s+\w{3,9}\s*\d{4}/gi, '')
        .replace(/\b\d{1,2}:\d{2}\s*(AM|PM)?\b/gi, '')
        .replace(/[\/\-\.,;:()]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      if (subject.length < 3) continue;
      events.push({
        id: makeId(),
        title: `${examType}: ${subject}`,
        date,
        type: 'exam',
        examType,
        subject,
        source: 'exam',
        allDay: true,
      });
    }
    return events;
  },

  _parseDate(str) {
    if (!str || typeof str !== 'string') return null;
    str = str.trim();

    // DD-MM-YYYY
    let m = str.match(/\b(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})\b/);
    if (m) {
      let y = +m[3]; if (y < 100) y += 2000;
      const mo = +m[2], d = +m[1];
      if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
      return `${y}-${String(mo).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    }

    // DD Month YYYY
    m = str.match(/\b(\d{1,2})\s+(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s*,?\s*(\d{4})\b/i);
    if (m) {
      const mo = MONTH_MAP[m[2].toLowerCase().slice(0,3)];
      if (!mo) return null;
      return `${m[3]}-${String(mo).padStart(2,'0')}-${String(+m[1]).padStart(2,'0')}`;
    }

    return null;
  },

  _hasDate(text) {
    return /\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4}/.test(text);
  },

  _clean(str) {
    return str.replace(/^\d+[\.\)]\s*/, '').replace(/\s+/g, ' ').trim();
  },

  /**
   * Compute gaps between consecutive exams
   * Returns array of gap objects
   */
  _computeGaps(sortedEvents) {
    const gaps = [];
    for (let i = 0; i < sortedEvents.length - 1; i++) {
      const curr = new Date(sortedEvents[i].date);
      const next = new Date(sortedEvents[i+1].date);
      const diffMs   = next - curr;
      const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));

      if (diffDays > 1) {
        gaps.push({
          after: sortedEvents[i],
          before: sortedEvents[i+1],
          gapDays: diffDays - 1,
          gapStart: this._addDays(sortedEvents[i].date, 1),
          gapEnd:   this._addDays(sortedEvents[i+1].date, -1),
        });
      }
    }
    return gaps;
  },

  _addDays(dateStr, days) {
    const d = new Date(dateStr);
    d.setDate(d.getDate() + days);
    return d.toISOString().slice(0, 10);
  },
};
