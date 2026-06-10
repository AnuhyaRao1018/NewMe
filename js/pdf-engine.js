/**
 * pdf-engine.js — PDF.js multi-page text extraction with table reconstruction
 *
 * CRITICAL RULE: Reads EVERY PAGE. Never stops after page 1.
 * Reconstructs table rows by grouping text items by Y-coordinate position.
 */

// PDF.js loaded via CDN in index.html
// Accessed as window.pdfjsLib

const PDF_WORKER_URL = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

export const PdfEngine = {

  async init() {
    if (!window.pdfjsLib) throw new Error('PDF.js not loaded');
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDF_WORKER_URL;
  },

  /**
   * Extract ALL text from ALL pages of a PDF.
   * Returns array of page objects with raw text and positioned items.
   */
  async extractAllPages(arrayBuffer) {
    await this.init();
    const loadingTask = window.pdfjsLib.getDocument({ data: arrayBuffer });
    const pdf = await loadingTask.promise;
    const numPages = pdf.numPages;

    console.log(`[PDF Engine] Total pages: ${numPages}`);

    const pages = [];
    for (let pageNum = 1; pageNum <= numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();
      const viewport = page.getViewport({ scale: 1 });

      // Extract items with position
      const items = textContent.items.map(item => ({
        text: item.str.trim(),
        x: Math.round(item.transform[4]),
        y: Math.round(viewport.height - item.transform[5]), // flip Y
        w: Math.round(item.width),
        h: Math.round(item.height),
        fontName: item.fontName || '',
      })).filter(i => i.text.length > 0);

      // Reconstruct rows: group items with similar Y values (±4px)
      const rows = this._groupIntoRows(items);

      // Build columns within each row (sorted by X)
      const tableRows = rows.map(row => ({
        y: row.y,
        cells: row.items.sort((a,b) => a.x - b.x).map(i => i.text),
        raw: row.items.sort((a,b) => a.x - b.x),
      }));

      const rawText = items.map(i => i.text).join(' ');

      pages.push({ pageNum, rawText, items, tableRows, viewport });
      console.log(`[PDF Engine] Page ${pageNum}: ${items.length} items, ${tableRows.length} rows`);
    }

    return pages;
  },

  /**
   * Group text items into rows by Y-coordinate proximity (±5px tolerance)
   */
  _groupIntoRows(items) {
    const rows = [];
    const tolerance = 5;

    for (const item of items) {
      const existing = rows.find(r => Math.abs(r.y - item.y) <= tolerance);
      if (existing) {
        existing.items.push(item);
        // Update row Y to average
        existing.y = Math.round(existing.items.reduce((s,i) => s + i.y, 0) / existing.items.length);
      } else {
        rows.push({ y: item.y, items: [item] });
      }
    }

    return rows.sort((a,b) => a.y - b.y);
  },

  /**
   * Detect columns in the extracted table rows.
   * Useful for almanac parsing where we need to split columns.
   * Returns column X-ranges by analyzing text positions.
   */
  detectColumns(pages) {
    const xPositions = [];
    for (const page of pages) {
      for (const row of page.tableRows) {
        for (const cell of row.raw) {
          xPositions.push(cell.x);
        }
      }
    }
    if (xPositions.length === 0) return [];

    // Cluster X positions into column groups
    xPositions.sort((a,b) => a - b);
    const clusters = [];
    let clusterStart = xPositions[0];
    let clusterPrev  = xPositions[0];

    for (let i = 1; i < xPositions.length; i++) {
      const gap = xPositions[i] - xPositions[i-1];
      if (gap > 40) { // 40px gap = new column
        clusters.push({ start: clusterStart, end: clusterPrev });
        clusterStart = xPositions[i];
      }
      clusterPrev = xPositions[i];
    }
    clusters.push({ start: clusterStart, end: clusterPrev });

    return clusters;
  },

  /**
   * Concatenate all page text for simple regex-based parsing
   */
  getAllText(pages) {
    return pages.map(p => p.rawText).join('\n');
  },

  /**
   * Get all table rows across all pages (flat)
   */
  getAllRows(pages) {
    return pages.flatMap(p => p.tableRows);
  },

  /**
   * Read a stored PDF from IndexedDB and process it
   */
  async processStoredFile(fileData) {
    if (!fileData || !fileData.data) return null;
    return this.extractAllPages(fileData.data);
  },
};
