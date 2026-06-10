/**
 * auth.js — Login / Logout / Session persistence
 * Session survives all restarts via localStorage + IndexedDB
 */
import { Storage } from './storage.js';
import { showToast } from './app.js';

const DEPARTMENTS = ['CSE','CSM','CSD','CSIT','IT','ECE','EEE','Mechanical','Civil','MBA','MCA','Other'];
const SEMESTERS   = ['1st','2nd','3rd','4th','5th','6th','7th','8th'];

export const Auth = {

  async init() {
    const user = await Storage.getUser();
    return user || null;
  },

  async login(formData) {
    const user = {
      name:       formData.name.trim(),
      email:      formData.email.trim().toLowerCase(),
      department: formData.department,
      branch:     formData.branch.trim(),
      semester:   formData.semester,
      section:    formData.section?.trim() || '',
      loginAt:    Date.now(),
    };
    if (!user.name || !user.email || !user.department || !user.branch || !user.semester) {
      throw new Error('Please fill in all required fields.');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user.email)) {
      throw new Error('Please enter a valid email address.');
    }
    await Storage.saveUser(user);
    return user;
  },

  async logout() {
    await Storage.clearUser();
    window.location.reload();
  },

  getInitials(name) {
    return name.split(' ').slice(0,2).map(w => w[0]).join('').toUpperCase();
  },

  renderLoginForm() {
    const deptOptions = DEPARTMENTS.map(d => `<option value="${d}">${d}</option>`).join('');
    const semOptions  = SEMESTERS.map(s => `<option value="${s}">${s} Semester</option>`).join('');

    return `
    <div class="mascot-field">
      <div class="login-bg-orb"></div>
      <div class="login-bg-orb"></div>
      <div class="login-bg-orb"></div>
      <span class="mascot">🐰</span>
      <span class="mascot">⏰</span>
      <span class="mascot">⏳</span>
      <span class="mascot">🐣</span>
      <span class="mascot">🫶🏻</span>
      <span class="mascot">🌸</span>
      <span class="mascot">✨</span>
      <span class="mascot">📚</span>
      <span class="mascot">🎓</span>
      <span class="mascot">💫</span>
    </div>

    <div class="login-card bounce-in">
      <div class="login-brand">
        <div class="login-brand-icon">🎓</div>
        <h1 class="gradient-text">AcadMe</h1>
        <p>Your smart academic companion ✨</p>
      </div>

      <form id="login-form" autocomplete="on">
        <div class="form-group">
          <label class="form-label" for="login-name">Full Name *</label>
          <input class="form-control" id="login-name" type="text"
                 placeholder="e.g. Tanuja Sharma" required autocomplete="name"/>
        </div>

        <div class="form-group">
          <label class="form-label" for="login-email">Email ID *</label>
          <input class="form-control" id="login-email" type="email"
                 placeholder="you@college.edu" required autocomplete="email"/>
        </div>

        <div class="form-group">
          <label class="form-label" for="login-dept">Department *</label>
          <select class="form-control" id="login-dept" required>
            <option value="" disabled selected>Select department</option>
            ${deptOptions}
          </select>
        </div>

        <div class="form-group">
          <label class="form-label" for="login-branch">Branch *</label>
          <input class="form-control" id="login-branch" type="text"
                 placeholder="e.g. CSE - A" required/>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div class="form-group">
            <label class="form-label" for="login-sem">Semester *</label>
            <select class="form-control" id="login-sem" required>
              <option value="" disabled selected>Select</option>
              ${semOptions}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="login-section">Section</label>
            <input class="form-control" id="login-section" type="text"
                   placeholder="A / B / C"/>
          </div>
        </div>

        <div id="login-error" class="hidden" style="color:var(--clr-exam-text);background:var(--clr-exam);padding:10px 14px;border-radius:8px;font-size:0.85rem;margin-bottom:12px;"></div>

        <button type="submit" class="btn btn-primary btn-block btn-lg" id="login-submit-btn">
          🚀 Let's Go!
        </button>
      </form>
    </div>`;
  },
};
