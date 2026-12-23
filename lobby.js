requireLogin();
const roomId = localStorage.getItem('trivia_room_id');
const playersBox = document.getElementById('display_players');
const statusBox = document.getElementById('lobby_message');
const deleteButton = document.getElementById('delete_room');
const leaveButton = document.getElementById('leave_room');
const pointsBox = document.getElementById('display_player_points');
let currentRoom = null;
document.getElementById('room_id').textContent = roomId || '—';
function renderPlayers(room) {
  const online = window.onlineRoomPlayers || new Set([localStorage.getItem('trivia_username')]);
  if (playersBox) playersBox.replaceChildren(...room.players.map(username => {
    const card=document.createElement('div'); card.className='player';
    const img=document.createElement('img');
    const isOnline = online.has(username);
    img.src = isOnline ? 'user_icon.png' : 'user_image_30opacity.png';
    img.alt = isOnline ? 'Online' : 'Offline';
    const label=document.createElement('h3'); label.textContent=username;
    card.append(img,label);
    if (room.is_admin && username !== localStorage.getItem('trivia_username')) {
      const kick=document.createElement('button'); kick.type='button'; kick.className='kick_player'; kick.textContent='Kick';
      kick.addEventListener('click', async () => {
        if (!confirm(`Kick ${username} from this room?`)) return;
        kick.disabled=true;
        try { await api.room(`/rooms/${encodeURIComponent(roomId)}/members/${encodeURIComponent(username)}`, 'DELETE'); await refreshRoom(); }
        catch (error) { statusBox.textContent=error.message; kick.disabled=false; }
      });
      card.append(kick);
    }
    return card;
  }));
  if (pointsBox) pointsBox.replaceChildren(...room.players.map(username => {
    const status=document.createElement('div'); status.className='player_status';
    const img=document.createElement('img');
    img.src=online.has(username) ? 'user_icon.png' : 'user_image_30opacity.png';
    img.alt=online.has(username) ? 'Online' : 'Offline';
    const name=document.createElement('h3'); name.textContent=username;
    const points=document.createElement('h4'); points.textContent='0 pts';
    status.append(img,name,points); return status;
  }));
}
window.addEventListener('room-presence-change', () => { if (currentRoom) renderPlayers(currentRoom); });
async function refreshRoom() {
  if (!roomId) { statusBox.textContent='Create or join a room to enter the lobby.'; return; }
  try {
    const room = await api.room(`/rooms/${encodeURIComponent(roomId)}`);
    currentRoom = room;
    document.getElementById('room_id').textContent = room.id;
    statusBox.textContent = `${room.name} · ${room.players.length}/${room.capacity} players`;
    renderPlayers(room);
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
