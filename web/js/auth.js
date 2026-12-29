import { signIn as apiSignIn, signUp as apiSignUp, signOut as apiSignOut, getProfile as apiGetProfile } from './api.js';
import { escapeHtml, formatDateGB } from './format.js';

export class AuthScreen {
  constructor({ element, api, onAuthenticated }) {
    this.element = element;
    this.api = api;
    this.onAuthenticated = onAuthenticated;
    this.mode = 'signin';
    this.messageEl = element.querySelector('#auth-message');
  }

  showMessage(text, error = true) {
    if (!this.messageEl) return;
    this.messageEl.textContent = text;
    this.messageEl.className = error ? 'message message-error' : 'message message-success';
    this.messageEl.hidden = false;
  }

  hideMessage() {
    if (this.messageEl) this.messageEl.hidden = true;
  }

  async init() {
    this.hideMessage();
    const session = await this.api.getSession();
    if (session) {
      const profile = await this.api.getProfile().catch(() => null);
      if (profile) {
        if (!profile.approved) {
          this.renderPending(profile);
        } else {
          this.onAuthenticated(profile);
        }
        return;
      }
    }
    await apiSignOut().catch(() => {});
    this.renderSignIn();
  }

  renderSignIn() {
    this.mode = 'signin';
    const signinCard = this.element.querySelector('#signin-card');
    const signupCard = this.element.querySelector('#signup-card');
    if (signinCard) signinCard.hidden = false;
    if (signupCard) signupCard.hidden = true;
    this.element.querySelector('#signin-form')?.addEventListener('submit', (e) => this.handleSignIn(e));
    this.element.querySelector('#goto-signup')?.addEventListener('click', () => this.renderSignUp());
  }

  renderSignUp() {
    this.mode = 'signup';
    const signinCard = this.element.querySelector('#signin-card');
    const signupCard = this.element.querySelector('#signup-card');
    if (signinCard) signinCard.hidden = true;
    if (signupCard) signupCard.hidden = false;
    this.element.querySelector('#signup-form')?.addEventListener('submit', (e) => this.handleSignUp(e));
    this.element.querySelector('#goto-signin')?.addEventListener('click', () => this.renderSignIn());
  }

  async handleSignIn(event) {
    event.preventDefault();
    this.hideMessage();
    const form = event.target;
    const email = form.email.value.trim();
    const password = form.password.value;
    if (!email || !password) {
      this.showMessage('Enter email and password.');
      return;
    }
    try {
      const btn = form.querySelector('#signin-btn');
      const original = btn.textContent;
      btn.disabled = true;
      btn.textContent = 'Signing in...';
      await apiSignIn(email, password);
      const profile = await apiGetProfile();
      if (!profile) {
        this.showMessage('Signed in but profile not found.');
        return;
      }
      if (!profile.approved) {
        this.renderPending(profile);
      } else {
        this.onAuthenticated(profile);
      }
    } catch (err) {
      this.showMessage(err.message || 'Sign in failed.');
    } finally {
      const btn = form.querySelector('#signin-btn');
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Sign in';
      }
    }
  }

  async handleSignUp(event) {
    event.preventDefault();
    this.hideMessage();
    const form = event.target;
    const fullName = form.full_name.value.trim();
    const designation = form.designation.value.trim();
    const email = form.email.value.trim();
    const password = form.password.value;
    if (!fullName || !email || !password) {
      this.showMessage('Enter full name, email and password.');
      return;
    }
    if (password.length < 8) {
      this.showMessage('Password must be at least 8 characters.');
      return;
    }
    try {
      const btn = form.querySelector('#signup-btn');
      const original = btn.textContent;
      btn.disabled = true;
      btn.textContent = 'Creating account...';
      await apiSignUp(email, password, fullName, designation);
      this.showMessage('Account created. It awaits approval before business data is visible.', false);
      btn.disabled = false;
      btn.textContent = original;
    } catch (err) {
      this.showMessage(err.message || 'Account creation failed.');
      const btn = form.querySelector('#signup-btn');
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Create account';
      }
    }
  }

  renderPending(profile) {
    this.element.querySelector('#signin-card')?.classList.add('hidden');
    this.element.querySelector('#signup-card')?.classList.add('hidden');
    this.element.querySelector('#signin-form')?.removeEventListener('submit', this.handleSignIn);
    const detail = this.element.querySelector('#pending-detail');
    if (detail) detail.textContent = `Signed in as ${escapeHtml(profile.email)} (${escapeHtml(profile.role)}). Your account is awaiting approval from a manager or administrator.`;
    const profileEl = this.element.querySelector('#pending-profile');
    if (profileEl) {
      profileEl.innerHTML = `
        <p><strong>Name:</strong> ${escapeHtml(profile.full_name)}</p>
        <p><strong>Email:</strong> ${escapeHtml(profile.email)}</p>
        <p><strong>Role:</strong> ${escapeHtml(profile.role)}</p>
        <p><strong>Status:</strong> Awaiting approval</p>
      `;
    }
    const signout = this.element.querySelector('#pending-signout');
    if (signout) {
      signout.onclick = async () => {
        try { await apiSignOut(); } catch {}
        this.renderSignIn();
      };
    }
    this.element.hidden = false;
  }
}
