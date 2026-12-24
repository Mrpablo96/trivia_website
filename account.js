requireLogin();
const form = document.getElementById('auth_form');
const message = document.getElementById('form_message');
const usernameInput = document.getElementById('username');
api.room('/users/me').then(user => {
  usernameInput.value = user.username;
  document.getElementById('account_username').textContent = user.username;
  localStorage.setItem('trivia_username', user.username);
}).catch(error => showFormMessage(message, error.message));
form.addEventListener('submit', async event => {
  event.preventDefault();
  const username = usernameInput.value.trim();
  const current_password = document.getElementById('current_password').value;
  const new_password = document.getElementById('new_password').value;
  const originalUsername = document.getElementById('account_username').textContent.trim();
  const changes = {};
  if (username !== originalUsername) {
    if (username.length < 3 || username.length > 20) return showFormMessage(message, 'اسم المستخدم يجب أن يكون بين 3 و20 حرفاً.');
    changes.username = username;
  }
  if (current_password || new_password) {
    if (!current_password || current_password.length < 8 || current_password.length > 18) return showFormMessage(message, 'أدخل كلمة المرور الحالية (8–18 حرفاً).');
    if (!new_password || new_password.length < 8 || new_password.length > 18) return showFormMessage(message, 'أدخل كلمة المرور الجديدة (8–18 حرفاً).');
    changes.current_password = current_password;
    changes.new_password = new_password;
  }
  if (!Object.keys(changes).length) return showFormMessage(message, 'لم يتم إدخال أي تغييرات.');
  try {
    const user = await api.room('/users/me', 'PUT', changes);
    localStorage.setItem('trivia_username', user.username);
    document.getElementById('account_username').textContent = user.username;
    usernameInput.value = user.username;
    document.getElementById('current_password').value = '';
    document.getElementById('new_password').value = '';
    showFormMessage(message, 'تم حفظ التغييرات بنجاح.', 'success');
  } catch (error) {
    showFormMessage(message, error.status === 401 ? 'كلمة المرور الحالية غير صحيحة.' : error.status === 409 ? 'اسم المستخدم مستخدم بالفعل.' : error.message);
  }
});
document.getElementById('delete_account').addEventListener('click', async () => {
  if (!confirm('هل أنت متأكد من حذف الحساب؟ سيتم حذف الحساب والغرف التي أنشأتها.')) return;
  try {
    await api.room('/users/me', 'DELETE');
    localStorage.removeItem('trivia_token'); localStorage.removeItem('trivia_refresh_token'); localStorage.removeItem('trivia_username'); localStorage.removeItem('trivia_room_id');
    location.href = 'index.html';
  } catch (error) { showFormMessage(message, error.message); }
});
document.getElementById('logout_account').addEventListener('click', () => {
  localStorage.removeItem('trivia_token');
  localStorage.removeItem('trivia_refresh_token');
  localStorage.removeItem('trivia_username');
  clearRoomSession();
  sessionStorage.removeItem('trivia_notice');
  location.replace('log_in.html');
});
