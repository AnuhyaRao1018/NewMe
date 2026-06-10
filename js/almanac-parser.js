/**
 * almanac-parser.js — Intelligent Academic Almanac PDF Parser
 *
 * CRITICAL RULES:
 * - Parse EVERY row on EVERY page
 * - Extract BOTH odd semester AND even semester date columns
 * - Expand EVERY date range day-by-day
 * - Never skip a single date
 * - Classify events by type (exam, holiday, academic)
 */
import { PdfEngine } from './pdf-engine.js';

// Date pattern variants found in almanacs
const DATE_PATTERNS = [
  // DD-MM-YYYY or DD/MM/YYYY
  /(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})/g,
  // DD Mon YYYY or DD Month YYYY
  /(\d{1,2})\s+(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{4})/gi,
  // Mon DD, YYYY
  /(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{1,2}),?\s+(\d{4})/gi,
];

const MONTH_MAP = {
  jan:1, january:1, feb:2, february:2, mar:3, march:3,
  apr:4, april:4, may:5, jun:6, june:6, jul:7, july:7,
  aug:8, august:8, sep:9, september:9, oct:10, october:10,
  nov:11, november:11, dec:12, december:12
};

// Event type keywords
const EXAM_KEYWORDS   = /mid\s*exam|mid\s*[1-9]|semester\s*exam|practical\s*exam|lab\s*external|viva|internal\s*exam|minor\s*exam|supplementary|end\s*sem|theory\s*exam/i;
const HOLIDAY_KEYWORDS= /holiday|vacation|break|recess|diwali|eid|christmas|pongal|ugadi|holi|onam|dussehra|republic|independence|gandhi|summer\s*break|winter\s*break|dasara/i;
const ODD_SEM_KEYWORDS  = /odd\s*sem|i\s*sem|iii\s*sem|v\s*sem|vii\s*sem|1st\s*sem|3rd\s*sem|5th\s*sem|7th\s*sem/i;
const EVEN_SEM_KEYWORDS = /even\s*sem|ii\s*sem|iv\s*sem|vi\s*sem|viii\s*sem|2nd\s*sem|4th\s*sem|6th\s*sem|8th\s*sem/i;

export const AlmanacParser = {

  /**
   * Parse almanac PDF pages and return array of events
   * @param {Array} pages - output of PdfEngine.extractAllPages()
   * @returns {Array} events
   */
  parse(pages) {
    const events = [];
    let eventId = 0;
    const makeId = () => `almanac_${++eventId}_${Date.now()}`;

    // Strategy 1: Table-based parsing (structured almanac)
    const tableEvents = this._parseTableStructure(pages, makeId);
    events.push(...tableEvents);

    // Strategy 2: Text-based fallback (unstructured / scanned text)
    if (tableEvents.length < 3) {
      const textEvents = this._parseRawText(PdfEngine.getAllText(pages), makeId);
      // Deduplicate
      for (const ev of textEvents) {
        if (!events.find(e => e.date === ev.date && e.title === ev.title)) {
          events.push(ev);
        }
      }
    }

    console.log(`[Almanac Parser] Total events extracted: ${events.length}`);
    return events;
  },

  /* ── Strategy 1: Table structure parsing ── */
  _parseTableStructure(pages, makeId) {
    const events = [];
    const allRows = PdfEngine.getAllRows(pages);

    // Detect column structure by looking for header row
    let colMap = this._detectColumnMap(allRows);

    for (const row of allRows) {
      if (row.cells.length < 2) continue;

      // Skip header rows
      if (this._isHeaderRow(row.cells)) continue;

      const eventName = this._extractEventName(row, colMap);
      if (!eventName || eventName.length < 3) continue;

      // Extract dates from all date columns
      const dateTexts = this._extractDateTexts(row, colMap);

      for (const { text, semType } of dateTexts) {
        const ranges = this._extractDateRanges(text);
        for (const { start, end } of ranges) {
          const expandedDates = this._expandDateRange(start, end);
          for (const date of expandedDates) {
            events.push(this._makeEvent(makeId(), eventName, date, semType, 'almanac'));
          }
        }
        // Also extract single dates
        const singles = this._extractSingleDates(text);
        for (const date of singles) {
          // Only add if not already covered by a range
          if (!events.find(e => e.date === date && e.title === eventName)) {
            events.push(this._makeEvent(makeId(), eventName, date, semType, 'almanac'));
          }
        }
      }
    }

    return events;
  },

  /* ── Detect which columns map to what ── */
  _detectColumnMap(rows) {
    // Find the header row
    for (const row of rows.slice(0, 20)) {
      const lc = row.cells.map(c => c.toLowerCase());
      const eventIdx = lc.findIndex(c => c.includes('event') || c.includes('activity') || c.includes('description') || c.includes('sl'));
      const oddIdx   = lc.findIndex(c => (c.includes('odd') || c.includes('i sem') || c.includes('1st')) && !c.includes('even'));
      const evenIdx  = lc.findIndex(c => c.includes('even') || c.includes('ii sem') || c.includes('2nd'));
      const dateIdx  = lc.findIndex(c => c.includes('date') && !c.includes('odd') && !c.includes('even'));

      if (oddIdx !== -1 || evenIdx !== -1 || dateIdx !== -1) {
        return {
          event: eventIdx !== -1 ? eventIdx : 0,
          odd:   oddIdx   !== -1 ? oddIdx   : (dateIdx !== -1 ? dateIdx : 1),
          even:  evenIdx  !== -1 ? evenIdx  : (dateIdx !== -1 ? dateIdx + 1 : 2),
          date:  dateIdx,
        };
      }
    }
    // Default: first col = event, second = odd dates, third = even dates
    return { event: 0, odd: 1, even: 2, date: -1 };
  },

  _isHeaderRow(cells) {
    const text = cells.join(' ').toLowerCase();
    return (text.includes('sl.no') || text.includes('s.no') ||
            (text.includes('event') && text.includes('date')) ||
            (text.includes('odd') && text.includes('even') && text.length < 100));
  },

  _extractEventName(row, colMap) {
    const idx = colMap.event;
    if (idx < row.cells.length) return row.cells[idx].replace(/^\d+[\.\)]\s*/, '').trim();
    // Fallback: find first cell that looks like a name (no date pattern)
    return row.cells.find(c => c.length > 3 && !/^\d+$/.test(c) && !this._hasDatePattern(c)) || '';
  },

  _extractDateTexts(row, colMap) {
    const result = [];

    // Try mapped odd column
    if (colMap.odd < row.cells.length && row.cells[colMap.odd]) {
      const t = row.cells[colMap.odd];
      if (this._hasDatePattern(t) || this._hasMonthName(t)) {
        result.push({ text: t, semType: 'odd' });
      }
    }

    // Try mapped even column
    if (colMap.even !== colMap.odd && colMap.even < row.cells.length && row.cells[colMap.even]) {
      const t = row.cells[colMap.even];
      if (this._hasDatePattern(t) || this._hasMonthName(t)) {
        result.push({ text: t, semType: 'even' });
      }
    }

    // If nothing found, scan all cells for dates
    if (result.length === 0) {
      row.cells.forEach((cell, i) => {
        if (i === colMap.event) return;
        if (this._hasDatePattern(cell) || this._hasMonthName(cell)) {
          const semType = ODD_SEM_KEYWORDS.test(cell)  ? 'odd' :
                          EVEN_SEM_KEYWORDS.test(cell) ? 'even' : 'both';
          result.push({ text: cell, semType });
        }
      });
    }

    return result;
  },

  /* ── Strategy 2: Raw text parsing ── */
  _parseRawText(text, makeId) {
    const events = [];
    // Split by newline and process each line
    const lines = text.split(/\n|;/).map(l => l.trim()).filter(l => l.length > 5);

    for (const line of lines) {
      if (this._isHeaderRow([line])) continue;
      const ranges  = this._extractDateRanges(line);
      const singles = this._extractSingleDates(line);
      const eventName = line.replace(/\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4}/g, '').replace(/to\s+/gi, '').trim().slice(0, 100);
      if (!eventName || eventName.length < 3) continue;

      const semType = ODD_SEM_KEYWORDS.test(line) ? 'odd' : EVEN_SEM_KEYWORDS.test(line) ? 'even' : 'both';

      for (const { start, end } of ranges) {
        for (const date of this._expandDateRange(start, end)) {
          events.push(this._makeEvent(makeId(), eventName, date, semType, 'almanac'));
        }
      }
      for (const date of singles) {
        if (!events.find(e => e.date === date && e.title === eventName)) {
          events.push(this._makeEvent(makeId(), eventName, date, semType, 'almanac'));
        }
      }
    }
    return events;
  },

  /* ── Date Extraction Utilities ── */

  _hasDatePattern(text) {
    return /\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4}/.test(text);
  },
  _hasMonthName(text) {
    return /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(text);
  },

  /**
   * Extract date ranges (start to end) from text
   * Returns [{start: Date, end: Date}, ...]
   */
  _extractDateRanges(text) {
    const ranges = [];
    // Pattern: date TO date (various separators)
    const rangePattern = /(\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4})\s*(?:to|–|—|-{1,3})\s*(\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4})/gi;

    let match;
    while ((match = rangePattern.exec(text)) !== null) {
      const start = this._parseDate(match[1]);
      const end   = this._parseDate(match[2]);
      if (start && end && start <= end) {
        ranges.push({ start, end });
      }
    }

    // Also try Mon DD to Mon DD YYYY format
    const monthRangePattern = /(\d{1,2}\s+\w{3,9})\s*(?:to|–|-{1,2})\s*(\d{1,2}\s+\w{3,9})\s*(\d{4})/gi;
    while ((match = monthRangePattern.exec(text)) !== null) {
      const start = this._parseDate(match[1] + ' ' + match[3]);
      const end   = this._parseDate(match[2] + ' ' + match[3]);
      if (start && end && start <= end) {
        ranges.push({ start, end });
      }
    }

    return ranges;
  },

  /**
   * Extract single standalone dates from text
   * Returns array of Date objects
   */
  _extractSingleDates(text) {
    const dates = [];
    const rangePattern = /(\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4})\s*(?:to|–|—|-{1,3})\s*(\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4})/gi;
    // Remove range patterns first
    const stripped = text.replace(rangePattern, ' ');

    const singlePattern = /\b(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})\b/g;
    let match;
    while ((match = singlePattern.exec(stripped)) !== null) {
      const d = this._parseDate(match[0]);
      if (d) dates.push(d);
    }

    // Month name patterns
    const monthPattern = /\b(\d{1,2})\s+(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s*,?\s*(\d{4})\b/gi;
    while ((match = monthPattern.exec(stripped)) !== null) {
      const d = this._parseDate(`${match[1]} ${match[2]} ${match[3]}`);
      if (d) dates.push(d);
    }

    return dates;
  },

  /**
   * Expand a date range day by day
   * Returns array of YYYY-MM-DD strings
   */
  _expandDateRange(start, end) {
    const dates = [];
    const current = new Date(start);
    const endDate = new Date(end);
    // Safety: max 365 days
    let safety = 0;
    while (current <= endDate && safety < 366) {
      dates.push(this._dateToString(current));
      current.setDate(current.getDate() + 1);
      safety++;
    }
    return dates;
  },

  /**
   * Parse various date format strings into Date object
   */
  _parseDate(str) {
    if (!str) return null;
    str = str.trim();

    // DD-MM-YYYY or DD/MM/YYYY or DD.MM.YYYY
    let m = str.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})$/);
    if (m) {
      let [, d, mo, y] = m;
      if (y.length === 2) y = '20' + y;
      const date = new Date(+y, +mo - 1, +d);
      if (isNaN(date.getTime())) return null;
      return date;
    }

    // DD Mon YYYY or DD Month YYYY
    m = str.match(/^(\d{1,2})\s+([A-Za-z]+),?\s+(\d{4})$/);
    if (m) {
      const mo = MONTH_MAP[m[2].toLowerCase().slice(0,3)];
      if (!mo) return null;
      return new Date(+m[3], mo - 1, +m[1]);
    }

    // Mon YYYY (for broad events — set to 1st of month)
    m = str.match(/^([A-Za-z]+)\s+(\d{4})$/);
    if (m) {
      const mo = MONTH_MAP[m[1].toLowerCase().slice(0,3)];
      if (!mo) return null;
      return new Date(+m[2], mo - 1, 1);
    }

    return null;
  },

  _dateToString(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  },

  /* ── Event Type Classification ── */
  _classifyEvent(title) {
    if (EXAM_KEYWORDS.test(title))    return 'exam';
    if (HOLIDAY_KEYWORDS.test(title)) return 'holiday';
    return 'academic';
  },

  _makeEvent(id, title, date, semType, source) {
    return {
      id,
      title: title.replace(/\s+/g, ' ').trim(),
      date: typeof date === 'string' ? date : this._dateToString(date),
      type: this._classifyEvent(title),
      semType,  // 'odd', 'even', 'both'
      source,
      allDay: true,
    };
  },
};
