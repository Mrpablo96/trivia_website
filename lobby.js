requireLogin();
const roomId = localStorage.getItem('trivia_room_id');
const playersBox = document.getElementById('display_players');
const statusBox = document.getElementById('lobby_message');
const deleteButton = document.getElementById('delete_room');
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
      card.append(img,label); return card;
    }));
    deleteButton.hidden = !room.is_admin;
  } catch (error) {
    statusBox.textContent = error.status===404 ? 'This room no longer exists.' : error.message;
    deleteButton.hidden=true;
  }
}
deleteButton.addEventListener('click', async () => {
  if (!confirm('Delete this room for everyone?')) return;
  try { await api.room(`/rooms/${encodeURIComponent(roomId)}`, 'DELETE'); localStorage.removeItem('trivia_room_id'); location.href='game_mode.html'; }
  catch (error) { statusBox.textContent=error.status===403 ? 'Only the room admin can delete it.' : error.message; }
});
refreshRoom();
setInterval(refreshRoom, 3000);
