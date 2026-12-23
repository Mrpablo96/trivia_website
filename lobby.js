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
  document.querySelectorAll('.award_points_menu').forEach(menu => menu.remove());
  const online = window.onlineRoomPlayers || new Set([localStorage.getItem('trivia_username')]);
  const ranking = [...room.players].sort((a, b) => (room.scores?.[b] || 0) - (room.scores?.[a] || 0));
  const oldPositions = new Map();
  if (pointsBox) pointsBox.querySelectorAll('.player_status').forEach(card => {
    if (card.dataset.username) oldPositions.set(card.dataset.username, card.getBoundingClientRect());
  });
  if (playersBox) playersBox.replaceChildren(...room.players.map(username => {
    const card=document.createElement('div'); card.className='player';
    const img=document.createElement('img');
    const isOnline = online.has(username);
    img.src = !isOnline ? 'user_image_30opacity.png' : username === room.admin_username ? 'admin2.png' : 'user_icon.png';
    if (isOnline && username === room.admin_username) img.classList.add('admin_avatar');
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
      const controls = document.createElement('div');
      controls.className = 'player_admin_controls';
      controls.append(kick);
      const pointsWrap = document.createElement('div');
      pointsWrap.className = 'points_menu_wrap';
      const pointsToggle = document.createElement('button');
      pointsToggle.type = 'button';
      pointsToggle.className = 'award_points_toggle';
      pointsToggle.textContent = 'زيادة النقاط';
      pointsToggle.setAttribute('aria-expanded', 'false');
      const menu = document.createElement('div');
      menu.className = 'award_points_menu';
      menu.hidden = true;
      document.body.append(menu);
      pointsToggle.addEventListener('click', () => {
        menu.hidden = !menu.hidden;
        if (!menu.hidden) {
          const rect = pointsToggle.getBoundingClientRect();
          menu.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - 120))}px`;
          menu.style.top = `${Math.min(rect.bottom + 5, window.innerHeight - 230)}px`;
        }
        pointsToggle.setAttribute('aria-expanded', String(!menu.hidden));
      });
      for (const amount of [200, 400, 600, 800, 1000]) {
        const option = document.createElement('button');
        option.type = 'button';
        option.textContent = `+${amount}`;
        option.addEventListener('click', async () => {
          option.disabled = true;
          try {
            await api.room(`/rooms/${encodeURIComponent(roomId)}/scores/increase`, 'POST', {username, points:amount});
            menu.hidden = true;
            menu.remove();
            pointsToggle.setAttribute('aria-expanded', 'false');
            await refreshRoom();
          } catch (error) {
            statusBox.textContent = error.message;
            option.disabled = false;
          }
        });
        menu.append(option);
      }
      pointsWrap.append(pointsToggle);
      controls.append(pointsWrap);
      card.append(controls);
    }
    return card;
  }));
  if (pointsBox) pointsBox.replaceChildren(...ranking.map(username => {
    const status=document.createElement('div'); status.className='player_status';
    status.dataset.username = username;
    const img=document.createElement('img');
    img.src=!online.has(username) ? 'user_image_30opacity.png' : username === room.admin_username ? 'admin2.png' : 'user_icon.png';
    if (online.has(username) && username === room.admin_username) img.classList.add('admin_avatar');
    img.alt=online.has(username) ? 'Online' : 'Offline';
    const name=document.createElement('h3'); name.textContent=username;
    const points=document.createElement('h4'); points.textContent=`${room.scores?.[username] || 0} pts`;
    status.append(img,name,points); return status;
  }));
  if (pointsBox) pointsBox.querySelectorAll('.player_status').forEach(card => {
    const old = oldPositions.get(card.dataset.username);
    if (!old) return;
    const next = card.getBoundingClientRect();
    const dx = old.left - next.left;
    const dy = old.top - next.top;
    if (dx || dy) card.animate([{transform:`translate(${dx}px, ${dy}px)`},{transform:'translate(0, 0)'}], {duration:260, easing:'ease-out'});
  });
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
