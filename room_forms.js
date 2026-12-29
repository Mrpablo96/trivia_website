requireLogin();
const createForm = document.getElementById('create_room_form');
const joinForm = document.getElementById('join_room_form');
const message = document.getElementById('form_message');
if (createForm) createForm.addEventListener('submit', async e => {
  e.preventDefault();
  const name = document.getElementById('room_name').value.trim();
  const capacity = Number(document.getElementById('members_number').value);
  if (name.length < 3 || name.length > 20) return showFormMessage(message, 'Room name must be 3–20 characters.');
  if (!Number.isInteger(capacity) || capacity < 2 || capacity > 11) return showFormMessage(message, 'Choose 2–11 members.');
  try { const room = await api.room('/rooms', 'POST', {name, capacity}); localStorage.setItem('trivia_room_id', room.id); location.href='trivia.html'; }
  catch (error) { showFormMessage(message, error.message); }
});
if (joinForm) joinForm.addEventListener('submit', async e => {
  e.preventDefault();
  const code = document.getElementById('ID').value.trim();
  if (!/^\d{6}$/.test(code)) return showFormMessage(message, 'Enter the six digit room code.');
  try { const room = await api.room(`/rooms/${encodeURIComponent(code)}/join`, 'POST'); localStorage.setItem('trivia_room_id', room.id); sessionStorage.setItem('trivia_join_sound', '1'); location.href='trivia.html'; }
  catch (error) { showFormMessage(message, error.status === 404 ? 'Room not found.' : error.status === 409 ? 'This room is full.' : error.message); }
});
