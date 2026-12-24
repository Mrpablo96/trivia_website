const authForm = document.getElementById('auth_form');
if (authForm?.dataset.mode === 'signup' && localStorage.getItem('trivia_token')) {
  clearRoomSession();
  location.replace('game_mode.html');
}
const sessionNotice = sessionStorage.getItem('trivia_notice');
if (sessionNotice && authForm) {
  showFormMessage(document.getElementById('form_message'), sessionNotice);
  sessionStorage.removeItem('trivia_notice');
}
if (authForm) authForm.addEventListener('submit', async event => {
  event.preventDefault();
  const username = document.getElementById('username').value.trim();
  const password = document.getElementById('password').value;
  const message = document.getElementById('form_message');
  if (username.length < 3 || username.length > 20) return showFormMessage(message, 'Username must be 3–20 characters.');
  if (password.length < 8 || password.length > 18) return showFormMessage(message, 'Password must be 8–18 characters.');
  const isSignup = authForm.dataset.mode === 'signup';
  try {
    if (isSignup) await api.signup(username, password);
    await api.login(username, password);
    showFormMessage(message, isSignup ? 'Account created.' : 'Logged in.', 'success');
    location.href = 'game_mode.html';
  } catch (error) {
    const text = error.status === 409 ? 'That username is already taken.' : error.status === 401 ? 'Username or password is incorrect.' : error.message;
    showFormMessage(message, text);
  }
});
