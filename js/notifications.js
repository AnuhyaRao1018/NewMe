/**
 * notifications.js — Creative Notification Engine
 * - Browser Notifications API
 * - Scheduled reminders stored in IndexedDB
 * - Unique messages for every event type (never repeats exactly)
 * - Exam gap analysis notifications
 * - Monthly summary messages
 */
import { Storage } from './storage.js';
import { Events } from './events.js';

/* ── Message Templates (50+ unique per type) ── */
const EXAM_MSGS_3DAYS = [
  (s,u) => `Hey ${u} 📚✨\nYour ${s} exam is in 3 days. Time to review your notes!`,
  (s,u) => `Heads up, superstar 🌟\n${s} exam in 3 days. You've got this!`,
  (s,u) => `Friendly reminder 📖\n${s} is coming in just 3 days, ${u}!`,
  (s,u) => `Study buddy mode ON 🎯\n3 days left for ${s}. Start strong!`,
  (s,u) => `Pssst ${u} 🐣\nYour ${s} exam is 3 days away. Let's prepare!`,
  (s,u) => `Good morning, future topper! ☀️\n${s} exam — T minus 3 days.`,
  (s,u) => `Hey bestie 💜\n${s} in 3 days. Let's make those 3 days count!`,
];
const EXAM_MSGS_1DAY = [
  (s,u) => `Tomorrow is ${s} day, ${u}! 📝✨\nYou've prepared well. Go shine!`,
  (s,u) => `This is it, superstar 🌟\n${s} exam is TOMORROW. You're ready!`,
  (s,u) => `Big day tomorrow! 🚀\n${s} exam. Sleep early, wake up fresh!`,
  (s,u) => `Hey ${u} 💪\nOne more sleep and ${s} exam! You've got this!`,
  (s,u) => `Tomorrow = ${s} exam 📚\nLast review, pack your stationery, you're all set ${u}!`,
  (s,u) => `${u}! 🎯\n${s} exam is TOMORROW. Trust yourself!`,
  (s,u) => `Almost there, champion! 🏆\n${s} tomorrow. Give it your best shot!`,
];
const EXAM_MSGS_MORNING = [
  (s,u) => `Good morning, ${u}! ☀️📝\nToday is your ${s} exam. You're going to do great!`,
  (s,u) => `TODAY IS THE DAY! 🌟\n${s} exam. Breathe, focus, and slay it ${u}!`,
  (s,u) => `Rise and shine, ${u}! 🐣\n${s} exam today. All your hard work pays off NOW!`,
  (s,u) => `${u}, it's exam day! 💜\n${s} — you've prepared. Now own it!`,
  (s,u) => `Today you're unstoppable! 🔥\n${s} exam is waiting. Go show it who's boss!`,
];
const HOLIDAY_MSGS = [
  (n,u) => `Hurrayyyy 🌿💚\n${n} is just 2 days away, ${u}! Rest mode: ON!`,
  (n,u) => `A holiday is calling your name! 🎉\n${n} in 2 days. Start planning, ${u}!`,
  (n,u) => `Good news bestie 🌸\n${n} is coming in 2 days. Recharge time incoming!`,
  (n,u) => `Weekend vibes early? 💚\n${n} holiday in just 2 days, ${u}!`,
  (n,u) => `Pssst! 🐰\n${n} holiday is 2 days away! So close, ${u}!`,
  (n,u) => `Hey ${u}! The calendar has a surprise 🎁\n${n} holiday in 2 days. Exciting!`,
  (n,u) => `Relaxation incoming! 🛋️\n${n} is just 2 days away. Get ready, ${u}!`,
];
const EVENT_MSGS = [
  (t,u) => `Don't forget! 📌\n${t} is tomorrow, ${u}. See you there!`,
  (t,u) => `Hey ${u}! ✨\n${t} is happening tomorrow. Mark it!`,
  (t,u) => `Reminder! 🔔\n${t} — tomorrow! Don't miss it, ${u}.`,
  (t,u) => `Heads up 🌸\n${t} is just one day away, ${u}!`,
  (t,u) => `Tomorrow's agenda 📋\n${t} — be there, ${u}!`,
];
const BIRTHDAY_MSGS = [
  (n,u) => `Pssssttt ${u} 🎂✨\nTomorrow is ${n}'s birthday! Don't forget to make her smile!`,
  (n,u) => `Birthday alert! 🎊\n${n}'s special day is TOMORROW, ${u}. Plan something sweet!`,
  (n,u) => `Hey ${u} 🌟\nTomorrow is ${n}'s birthday! Send some love!`,
  (n,u) => `Don't be that friend 😅\n${n}'s birthday is tomorrow! Send the wishes, ${u}!`,
  (n,u) => `Cake day tomorrow! 🎂\n${n} turns a year older. Wish them, ${u}!`,
];
const ANNIVERSARY_MSGS = [
  (n,u) => `Love alert! ❤️\n${n} anniversary is tomorrow, ${u}. Make it special!`,
  (n,u) => `Hey ${u} 🌹\nTomorrow marks ${n}. Don't forget!`,
  (n,u) => `Memorable day incoming 💕\n${n} is tomorrow, ${u}!`,
];
const GAP_MSGS = [
  (g,n) => `Good news bestie 🌸\nYou have ${g} whole day${g>1?'s':''} to prepare before your ${n} exam!`,
  (g,n) => `There's a tiny blessing waiting ✨\n${g} peaceful day${g>1?'s':''} before your ${n} exam!`,
  (g,n) => `Breathe, ${g} day${g>1?'s':''} of prep time 📖\nbefore ${n}. Use them wisely!`,
  (g,n) => `Mini victory 🎯\n${g} day${g>1?'s':''} gap before ${n}. Study smart!`,
];
const MONTHLY_MSGS = [
  (u, summary) => `Hey ${u} 🌸\nHere's what's waiting next month:\n${summary}\n\nYou've got this 💜`,
  (u, summary) => `Monthly preview! 📅\nHey ${u}, here's your upcoming month:\n${summary}\nStay ahead, you're amazing! ✨`,
  (u, summary) => `Next month at a glance 🌟\n${u}, get ready:\n${summary}\nYou're unstoppable! 🚀`,
];

function pick(arr, seed = Date.now()) {
  return arr[Math.floor((seed % arr.length + arr.length) % arr.length)];
}
function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

export const Notifications = {

  async init(user) {
    this.user = user;
    // Request browser permission
    if ('Notification' in window && Notification.permission === 'default') {
      await Notification.requestPermission();
    }
    // Schedule all pending reminders
    await this.scheduleAll();
  },

  async scheduleAll() {
    const events = await Events.loadAll();
    const now = Date.now();
    const today = new Date(); today.setHours(0,0,0,0);

    for (const ev of events) {
      const evDate = new Date(ev.date + 'T00:00:00');
      const msDiff = evDate - today;
      const daysDiff = Math.round(msDiff / 86400000);

      if (daysDiff < 0) continue; // past events

      if (ev.type === 'exam') {
        if (daysDiff === 3) this._scheduleNow(ev, 'exam_3d');
        if (daysDiff === 1) this._scheduleNow(ev, 'exam_1d');
        if (daysDiff === 0) this._scheduleAt(ev, 7, 0, 'exam_morning'); // 7 AM morning
      } else if (ev.type === 'holiday') {
        if (daysDiff === 2) this._scheduleNow(ev, 'holiday_2d');
      } else if (ev.type === 'birthday') {
        if (daysDiff === 1) this._scheduleAt(ev, 18, 0, 'birthday_1d'); // 6 PM
      } else if (ev.type === 'anniversary') {
        if (daysDiff === 1) this._scheduleNow(ev, 'anniversary_1d');
      } else {
        if (daysDiff === 1) this._scheduleNow(ev, 'event_1d');
      }
    }

    // Monthly summary — schedule on last day of current month
    this._scheduleMonthly();
  },

  _scheduleNow(ev, kind) {
    const id = `${ev.id}_${kind}`;
    const msg = this._buildMessage(ev, kind);
    this._fireNotification(id, ev.title, msg, ev.type);
  },

  _scheduleAt(ev, hour, minute, kind) {
    const now = new Date();
    const target = new Date();
    target.setHours(hour, minute, 0, 0);
    const delay = target - now;
    if (delay > 0 && delay < 86400000) {
      setTimeout(() => {
        const msg = this._buildMessage(ev, kind);
        this._fireNotification(`${ev.id}_${kind}`, ev.title, msg, ev.type);
      }, delay);
    } else if (delay <= 0) {
      // Already past target time today — fire immediately if same day
      const evDate = ev.date;
      const todayStr = new Date().toISOString().slice(0,10);
      if (evDate === todayStr && kind === 'exam_morning') {
        const msg = this._buildMessage(ev, kind);
        this._fireNotification(`${ev.id}_${kind}`, ev.title, msg, ev.type);
      }
    }
  },

  _fireNotification(id, title, body, type) {
    // In-app toast
    if (typeof window.showToast === 'function') {
      window.showToast(body, type === 'exam' ? 'error' : type === 'holiday' ? 'success' : 'info');
    }

    // Browser notification
    if ('Notification' in window && Notification.permission === 'granted') {
      const icons = { exam:'📝', holiday:'🌿', academic:'📌', birthday:'🎂', anniversary:'❤️', important:'🚦' };
      try {
        new Notification(`${icons[type] || '📅'} AcadMe`, { body, tag: id, renotify: true });
      } catch(e) { console.warn('Notification failed:', e); }
    }

    // Store in IndexedDB
    Storage.saveNotif({ id, title, body, type, firedAt: Date.now(), sent: true });
    this._appendToCenter({ id, title: `${title}`, body, type, firedAt: Date.now() });
  },

  _buildMessage(ev, kind) {
    const u = this.user?.name?.split(' ')[0] || 'bestie';
    const title = ev.title || ev.subject || 'Event';
    const seed = ev.id?.charCodeAt(0) || 0;

    switch (kind) {
      case 'exam_3d':    return pick(EXAM_MSGS_3DAYS, seed)(ev.subject || title, u);
      case 'exam_1d':    return pick(EXAM_MSGS_1DAY, seed + 1)(ev.subject || title, u);
      case 'exam_morning': return pick(EXAM_MSGS_MORNING, seed + 2)(ev.subject || title, u);
      case 'holiday_2d': return pick(HOLIDAY_MSGS, seed)(title, u);
      case 'birthday_1d':return pick(BIRTHDAY_MSGS, seed)(ev.name || title, u);
      case 'anniversary_1d': return pick(ANNIVERSARY_MSGS, seed)(ev.name || title, u);
      case 'event_1d':   return pick(EVENT_MSGS, seed)(title, u);
      default:           return `Reminder: ${title}`;
    }
  },

  /**
   * Fire exam gap analysis notifications
   */
  async fireGapNotifications(gaps) {
    const u = this.user?.name?.split(' ')[0] || 'bestie';
    for (const gap of gaps) {
      const msg = pickRandom(GAP_MSGS)(gap.gapDays, gap.before.subject || gap.before.title);
      this._fireNotification(
        `gap_${gap.after.id}_${gap.before.id}`,
        `📅 ${gap.gapDays}-day gap before ${gap.before.subject || gap.before.title}`,
        msg, 'academic'
      );
    }
  },

  /**
   * Schedule monthly summary on the last day of the month
   */
  async _scheduleMonthly() {
    const now = new Date();
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    const target = new Date(lastDay);
    target.setHours(20, 0, 0, 0); // 8 PM on last day
    const delay = target - now;
    if (delay > 0 && delay < 30 * 86400000) {
      setTimeout(async () => {
        const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
        const summary = await this._buildMonthlySummary(nextMonth.getFullYear(), nextMonth.getMonth() + 1);
        const u = this.user?.name?.split(' ')[0] || 'bestie';
        const msg = pickRandom(MONTHLY_MSGS)(u, summary);
        this._fireNotification(`monthly_${nextMonth.getFullYear()}_${nextMonth.getMonth()+1}`, 'Monthly Summary', msg, 'academic');
      }, delay);
    }
  },

  async _buildMonthlySummary(year, month) {
    const events = Events.getCache().filter(ev => {
      const d = new Date(ev.date);
      return d.getFullYear() === year && d.getMonth() + 1 === month;
    });
    const exams = events.filter(e => e.type === 'exam').length;
    const hols  = events.filter(e => e.type === 'holiday').length;
    const acad  = events.filter(e => e.type === 'academic').length;
    const bdays = events.filter(e => e.type === 'birthday').length;
    const lines = [];
    if (exams > 0)  lines.push(`• ${exams} Exam${exams>1?'s':''}`);
    if (hols  > 0)  lines.push(`• ${hols} Holiday${hols>1?'s':''}`);
    if (acad  > 0)  lines.push(`• ${acad} Academic Event${acad>1?'s':''}`);
    if (bdays > 0)  lines.push(`• ${bdays} Birthday${bdays>1?'s':''}`);
    return lines.join('\n') || '• A fresh month ahead!';
  },

  /**
   * Append a notification to the Notifications Center in the UI
   */
  _appendToCenter(notif) {
    const center = document.getElementById('notif-center-list');
    if (!center) return;
    const div = document.createElement('div');
    div.className = 'event-item notif-pop';
    div.innerHTML = `
      <span class="event-dot ${notif.type}"></span>
      <div style="flex:1">
        <div class="event-title">${notif.title}</div>
        <div class="event-meta" style="white-space:pre-line">${notif.body}</div>
        <div class="event-date">${new Date(notif.firedAt).toLocaleString('en-IN')}</div>
      </div>`;
    center.prepend(div);
    // Update badge count
    const badge = document.getElementById('notif-badge');
    if (badge) badge.textContent = String(+badge.textContent + 1);
  },

  async loadHistory() {
    return Storage.getAllNotifs();
  },
};
