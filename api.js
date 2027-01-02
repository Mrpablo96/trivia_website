// Override with window.API_BASE_URL before loading this file when needed.
const API_BASE_URL = window.API_BASE_URL || 'https://crossing-ste-exercise-utilities.trycloudflare.com';
let refreshPromise = null;
const roomSnapshots = new Map();
function clearRoomSession() {
  localStorage.removeItem('trivia_room_id');
}
function endSession() {
  localStorage.removeItem('trivia_token');
  localStorage.removeItem('trivia_refresh_token');
  localStorage.removeItem('trivia_username');
  localStorage.removeItem('trivia_room_id');
  sessionStorage.setItem('trivia_notice', 'انتهت الجلسة، يرجى تسجيل الدخول مجدداً');
  location.href = 'log_in.html';
}
async function refreshAccessToken() {
  if (!refreshPromise) refreshPromise = (async () => {
    const refreshToken = localStorage.getItem('trivia_refresh_token');
    if (!refreshToken) throw new Error('Session expired');
    const response = await fetch(`${API_BASE_URL}/refresh`, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({refresh_token:refreshToken})});
    if (!response.ok) {
      const error = new Error('Session expired');
      error.sessionExpired = response.status === 401;
      throw error;
    }
    const result = await response.json();
    localStorage.setItem('trivia_token', result.access_token);
    return result.access_token;
  })().finally(() => { refreshPromise = null; });
  return refreshPromise;
}
const api = {
  async request(path, options = {}, allowRefresh = true) {
    let response;
    try {
      response = await fetch(`${API_BASE_URL}${path}`, options);
    } catch {
      throw new Error('Cannot reach the server. Check that FastAPI is running and API_BASE_URL is correct.');
    }
    let body = null;
    try { body = await response.json(); } catch {}
    if (allowRefresh && response.status === 401 && options.headers?.Authorization && (body?.detail === 'Could not validate credentials' || body?.detail === 'Not authenticated')) {
      let token;
      try { token = await refreshAccessToken(); }
      catch (error) {
        if (error.sessionExpired || !localStorage.getItem('trivia_refresh_token')) endSession();
        throw error;
      }
      return this.request(path, {...options, headers:{...options.headers, Authorization:`Bearer ${token}`}}, false);
    }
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
    if (result.refresh_token) localStorage.setItem('trivia_refresh_token', result.refresh_token);
    localStorage.setItem('trivia_username', username);
    return result;
  },
  async room(path, method='GET', data) {
    const token = localStorage.getItem('trivia_token');
    if (!token) throw new Error('Please log in first.');
    const result = await this.request(path, {method, headers:{'Content-Type':'application/json', Authorization:`Bearer ${token}`}, ...(data ? {body:JSON.stringify(data)} : {})});
    if (method !== 'GET') roomSnapshots.clear();
    return result;
  },
  async roomSnapshot(path) {
    const token = localStorage.getItem('trivia_token');
    const key = `${token}:${path}`;
    const cached = roomSnapshots.get(key);
    if (cached && (cached.pending || Date.now() - cached.time < 2500)) {
      return cached.promise.then(room => ({
        ...room, server_time: room.server_time + (Date.now() - cached.time) / 1000
      }));
    }
    const entry = {pending:true, time:0};
    entry.promise = this.room(path).then(room => {
      entry.pending = false;
      entry.time = Date.now();
      return room;
    }).catch(error => {
      if (roomSnapshots.get(key) === entry) roomSnapshots.delete(key);
      throw error;
    });
    roomSnapshots.set(key, entry);
    return entry.promise;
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
