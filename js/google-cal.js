/**
 * google-cal.js — Google Calendar OAuth2 + REST API Integration
 * Uses OAuth 2.0 Implicit/Token flow (no backend needed for a static app).
 * Pushes events to user's Google Calendar with custom reminders.
 *
 * SETUP: Replace GOOGLE_CLIENT_ID with your own Google Cloud project OAuth client ID.
 * See: https://console.cloud.google.com/apis/credentials
 */

const GOOGLE_CLIENT_ID = 'YOUR_GOOGLE_CLIENT_ID_HERE'; // ← Replace before use
const GOOGLE_SCOPES    = 'https://www.googleapis.com/auth/calendar.events';
const GOOGLE_API_BASE  = 'https://www.googleapis.com/calendar/v3';
const TOKEN_KEY        = 'ac_google_token';
const TOKEN_EXP_KEY    = 'ac_google_token_exp';

export const GoogleCal = {

  get token()   { return localStorage.getItem(TOKEN_KEY); },
  get tokenExp(){ return +localStorage.getItem(TOKEN_EXP_KEY) || 0; },
  get isLinked(){ return !!this.token && Date.now() < this.tokenExp; },

  /**
   * Start OAuth2 implicit flow
   */
  connect() {
    if (GOOGLE_CLIENT_ID === 'YOUR_GOOGLE_CLIENT_ID_HERE') {
      alert('Google Calendar integration requires a Google Cloud OAuth Client ID.\n\nPlease:\n1. Go to console.cloud.google.com\n2. Create OAuth 2.0 credentials\n3. Add your Client ID to js/google-cal.js');
      return;
    }
    const params = new URLSearchParams({
      client_id:     GOOGLE_CLIENT_ID,
      redirect_uri:  window.location.href.split('#')[0],
      response_type: 'token',
      scope:         GOOGLE_SCOPES,
      include_granted_scopes: 'true',
    });
    window.location.href = `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
  },

  /**
   * Handle OAuth callback (called on page load if hash contains access_token)
   */
  handleCallback() {
    const hash = window.location.hash.slice(1);
    if (!hash.includes('access_token')) return false;
    const params = new URLSearchParams(hash);
    const token      = params.get('access_token');
    const expiresIn  = +params.get('expires_in') || 3600;
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
      localStorage.setItem(TOKEN_EXP_KEY, String(Date.now() + expiresIn * 1000));
      // Clean URL
      window.history.replaceState({}, document.title, window.location.pathname);
      return true;
    }
    return false;
  },

  disconnect() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(TOKEN_EXP_KEY);
  },

  /**
   * Push a single event to Google Calendar
   */
  async pushEvent(ev) {
    if (!this.isLinked) throw new Error('Not connected to Google Calendar');

    const gcEvent = this._toGoogleEvent(ev);
    const res = await fetch(`${GOOGLE_API_BASE}/calendars/primary/events`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(gcEvent),
    });

    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error?.message || 'Google Calendar API error');
    }
    return res.json();
  },

  /**
   * Push all events to Google Calendar
   */
  async pushAll(events, onProgress) {
    const results = { success: 0, failed: 0, errors: [] };
    for (let i = 0; i < events.length; i++) {
      try {
        await this.pushEvent(events[i]);
        results.success++;
      } catch (e) {
        results.failed++;
        results.errors.push({ event: events[i].title, error: e.message });
      }
      if (onProgress) onProgress(i + 1, events.length);
      // Rate limiting: 5 requests/second
      if (i % 5 === 4) await this._sleep(1000);
    }
    return results;
  },

  /**
   * Convert app event to Google Calendar event format
   */
  _toGoogleEvent(ev) {
    const colorId = { exam: '11', holiday: '2', academic: '5', birthday: '7', anniversary: '3', important: '6' }[ev.type] || '1';
    const gcEvent = {
      summary:     ev.title,
      description: [ev.subject, ev.note, ev.semType ? `(${ev.semType} semester)` : ''].filter(Boolean).join('\n'),
      start: { date: ev.date },
      end:   { date: this._nextDay(ev.date) },
      colorId,
      reminders: {
        useDefault: false,
        overrides:  this._getReminders(ev),
      },
    };
    if (ev.recurring && (ev.type === 'birthday' || ev.type === 'anniversary')) {
      gcEvent.recurrence = ['RRULE:FREQ=YEARLY'];
    }
    return gcEvent;
  },

  _getReminders(ev) {
    switch (ev.type) {
      case 'exam':
        return [
          { method: 'popup', minutes: 3 * 24 * 60 },
          { method: 'popup', minutes: 24 * 60 },
          { method: 'email', minutes: 24 * 60 },
          { method: 'popup', minutes: 120 },
        ];
      case 'holiday':
        return [{ method: 'popup', minutes: 2 * 24 * 60 }];
      case 'birthday':
        return [{ method: 'popup', minutes: 24 * 60 + 360 }]; // 6PM day before
      case 'anniversary':
        return [{ method: 'popup', minutes: 24 * 60 }];
      default:
        return [{ method: 'popup', minutes: 24 * 60 }];
    }
  },

  _nextDay(dateStr) {
    const d = new Date(dateStr + 'T00:00:00');
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  },

  _sleep(ms) { return new Promise(r => setTimeout(r, ms)); },
};
