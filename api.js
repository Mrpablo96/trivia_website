// Override with window.API_BASE_URL before loading this file when needed.
const API_BASE_URL = window.API_BASE_URL || 'https://administrator-vegetation-acre-concentrate.trycloudflare.com';
const api = {
  async request(path, options = {}) {
    let response;
    try {
      response = await fetch(`${API_BASE_URL}${path}`, options);
    } catch {
      throw new Error('Cannot reach the server. Check that FastAPI is running and API_BASE_URL is correct.');
    }
    let body = null;
    try { body = await response.json(); } catch {}
    if (!response.ok) {
      const error = new Error(body?.detail || `Request failed (${response.status})`);
      error.status = response.status;
      throw error;
    }
    return body;
  },
  async signup(username, password) {
    return this.request('/users/create', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({username, password}) });
  },
  async login(username, password) {
    const form = new URLSearchParams({username, password});
    const result = await this.request('/login', {method:'POST', headers:{'Content-Type':'application/x-www-form-urlencoded'}, body:form});
    localStorage.setItem('trivia_token', result.access_token);
    localStorage.setItem('trivia_username', username);
    return result;
  },
  async room(path, method='GET', data) {
    const token = localStorage.getItem('trivia_token');
    if (!token) throw new Error('Please log in first.');
    return this.request(path, {method, headers:{'Content-Type':'application/json', Authorization:`Bearer ${token}`}, ...(data ? {body:JSON.stringify(data)} : {})});
  }
};
function showFormMessage(element, message, kind='error') {
  if (!element) return;
  element.textContent = message;
  element.dataset.kind = kind;
  element.hidden = !message;
}
function requireLogin() {
  if (!localStorage.getItem('trivia_token')) location.href='log_in.html';
}
