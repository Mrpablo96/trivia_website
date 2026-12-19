requireLogin();
const roomId = localStorage.getItem('trivia_room_id');
const playersBox = document.getElementById('display_players');
const statusBox = document.getElementById('lobby_message');
const deleteButton = document.getElementById('delete_room');
const leaveButton = document.getElementById('leave_room');
document.getElementById('room_id').textContent = roomId || '—';
async function refreshRoom() {
  if (!roomId) { statusBox.textContent='Create or join a room to enter the lobby.'; return; }
  try {
    const room = await api.room(`/rooms/${encodeURIComponent(roomId)}`);
    document.getElementById('room_id').textContent = room.id;
    statusBox.textContent = `${room.name} · ${room.players.length}/${room.capacity} players`;
    playersBox.replaceChildren(...room.players.map(username => {
      const card=document.createElement('div'); card.className='player';
      const img=document.createElement('img'); img.src='user_icon.png'; img.alt='';
      const label=document.createElement('h3'); label.textContent=username;
      card.append(img,label);
      if (room.is_admin && username !== localStorage.getItem('trivia_username')) {
        const kick = document.createElement('button');
        kick.type = 'button';
        kick.className = 'kick_player';
        kick.textContent = 'Kick';
        kick.addEventListener('click', async () => {
          if (!confirm(`Kick ${username} from this room?`)) return;
          kick.disabled = true;
          try {
            await api.room(`/rooms/${encodeURIComponent(roomId)}/members/${encodeURIComponent(username)}`, 'DELETE');
            await refreshRoom();
          } catch (error) {
            statusBox.textContent = error.status === 403 ? 'Only the room admin can kick players.' : error.message;
            kick.disabled = false;
          }
        });
        card.append(kick);
      }
      return card;
    }));
    deleteButton.hidden = !room.is_admin;
  } catch (error) {
    if (error.status === 403) {
      localStorage.removeItem('trivia_room_id');
      location.href = 'game_mode.html';
      return;
    }
    statusBox.textContent = error.status===404 ? 'This room no longer exists.' : error.message;
    deleteButton.hidden=true;
  }
}
deleteButton.addEventListener('click', async () => {
  if (!confirm('Delete this room for everyone?')) return;
  try { await api.room(`/rooms/${encodeURIComponent(roomId)}`, 'DELETE'); localStorage.removeItem('trivia_room_id'); location.href='game_mode.html'; }
  catch (error) { statusBox.textContent=error.status===403 ? 'Only the room admin can delete it.' : error.message; }
});
leaveButton.addEventListener('click', async () => {
  if (!confirm('Leave this room?')) return;
  leaveButton.disabled = true;
  try {
    const result = await api.room(`/rooms/${encodeURIComponent(roomId)}/leave`, 'POST');
    localStorage.removeItem('trivia_room_id');
    statusBox.textContent = result.message;
    location.href = 'game_mode.html';
  } catch (error) {
    statusBox.textContent = error.status === 404 ? 'This room no longer exists.' : error.message;
    leaveButton.disabled = false;
  }
});
refreshRoom();
setInterval(refreshRoom, 3000);
