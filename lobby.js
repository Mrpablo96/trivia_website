requireLogin();
const roomId = localStorage.getItem('trivia_room_id');
const playersBox = document.getElementById('display_players');
const statusBox = document.getElementById('lobby_message');
const deleteButton = document.getElementById('delete_room');
const leaveButton = document.getElementById('leave_room');
leaveButton.hidden = true;
deleteButton.textContent = 'انهاء اللعبة';
const pointsBox = document.getElementById('display_player_points');
let currentRoom = null;
let lastActiveUsername = null;
let removalPending = false;
let skipRemovalAnimation = false;
let roomCheckPending = false;
let leavingRoomPage = false;
let lastRoomDisplay = '';
function returnToRoomSelection(message) {
  if (leavingRoomPage) return;
  leavingRoomPage = true;
  clearRoomSession();
  if (message && !window.roomRemovalNoticeShown) {
    window.roomRemovalNoticeShown = true;
    alert(message);
  }
  location.replace('game_mode.html');
}
document.getElementById('room_id').textContent = roomId || '—';
function renderPlayers(room) {
  if (removalPending) return;
  const remaining = new Set(room.players);
  const removedCards = [
    ...Array.from(playersBox?.querySelectorAll('[data-username]') || []),
    ...Array.from(pointsBox?.querySelectorAll('[data-username]') || [])
  ].filter(card => !remaining.has(card.dataset.username));
  if (!skipRemovalAnimation && removedCards.length && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    removalPending = true;
    const fades = removedCards.map(card => card.animate(
      [{opacity:1}, {opacity:0}], {duration:200, easing:'ease-out', fill:'forwards'}
    ).finished.catch(() => {}));
    Promise.all(fades).then(() => {
      removalPending = false;
      skipRemovalAnimation = true;
      if (currentRoom) renderPlayers(currentRoom);
      skipRemovalAnimation = false;
    });
    return;
  }
  const newActiveUsername = room.active_username !== lastActiveUsername ? room.active_username : null;
  lastActiveUsername = room.active_username;
  document.querySelectorAll('.award_points_menu').forEach(menu => menu.remove());
  const online = window.onlineRoomPlayers || new Set([localStorage.getItem('trivia_username')]);
  const ranking = room.players
    .filter(username => username !== room.admin_username)
    .sort((a, b) => (room.scores?.[b] || 0) - (room.scores?.[a] || 0));
  const oldPositions = new Map();
  const oldLobbyPositions = new Map();
  playersBox?.querySelectorAll('[data-username]').forEach(card => {
    oldLobbyPositions.set(card.dataset.username, card.getBoundingClientRect());
  });
  if (pointsBox) pointsBox.querySelectorAll('.player_status').forEach(card => {
    if (card.dataset.username) oldPositions.set(card.dataset.username, card.getBoundingClientRect());
  });
  if (playersBox) playersBox.replaceChildren(...room.players.map(username => {
    const card=document.createElement('div'); card.className='player';
    card.dataset.username = username;
    const img=document.createElement('img');
    const isOnline = online.has(username);
    img.src = !isOnline ? 'user_image_30opacity.png' : username === room.admin_username ? 'admin2.png' : username === room.active_username && !room.turn_expired ? 'active_player.png' : 'user_icon.png';
    if (isOnline && username === room.admin_username) img.classList.add('admin_avatar');
    if (isOnline && username === room.active_username && !room.turn_expired) img.classList.add('active_avatar');
    if (isOnline && username === newActiveUsername) img.classList.add('active_avatar_enter');
    img.alt = isOnline ? 'Online' : 'Offline';
    const label=document.createElement('h3'); label.textContent=username;
    card.append(img,label);
    if (room.is_admin && username !== localStorage.getItem('trivia_username')) {
      const kick=document.createElement('button'); kick.type='button'; kick.className='kick_player'; kick.textContent='طرد';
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
          if (!confirm(`سيتم اضافة ${amount} نقطة , متأكد من الاختيار ؟ لا يمكن التراجع عن القرار لاحقا !`)) return;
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
      const turnButton = document.createElement('button');
      turnButton.type = 'button';
      turnButton.className = 'give_turn_button';
      turnButton.textContent = room.active_username === username ? (room.turn_expired ? 'بانتظار القرار' : 'الدور معه') : 'اعطاء الدور';
      turnButton.disabled = room.active_username === username;
      turnButton.addEventListener('click', async () => {
        turnButton.disabled = true;
        try {
          await api.room(`/rooms/${encodeURIComponent(roomId)}/turn`, 'POST', {username});
          await refreshRoom();
        } catch (error) {
          statusBox.textContent = error.message;
          turnButton.disabled = false;
        }
      });
      controls.append(turnButton);
      if (room.active_username === username) {
        const wrongAnswer = document.createElement('button');
        wrongAnswer.type = 'button';
        wrongAnswer.className = 'wrong_answer_button';
        wrongAnswer.textContent = 'اجابة خاطئة';
        wrongAnswer.addEventListener('click', async () => {
          wrongAnswer.disabled = true;
          try {
            await api.room(`/rooms/${encodeURIComponent(roomId)}/turn/end`, 'POST', {username});
            await refreshRoom();
          } catch (error) {
            statusBox.textContent = error.message;
            wrongAnswer.disabled = false;
          }
        });
        controls.append(wrongAnswer);
      }
      card.append(controls);
    }
    return card;
  }));
  const statusCards = ranking.map(username => {
    const status=document.createElement('div'); status.className='player_status';
    status.dataset.username = username;
    const img=document.createElement('img');
    img.src=!online.has(username) ? 'user_image_30opacity.png' : username === room.admin_username ? 'admin2.png' : username === room.active_username && !room.turn_expired ? 'active_player.png' : 'user_icon.png';
    if (online.has(username) && username === room.admin_username) img.classList.add('admin_avatar');
    if (online.has(username) && username === room.active_username && !room.turn_expired) img.classList.add('active_avatar');
    if (online.has(username) && username === newActiveUsername) img.classList.add('active_avatar_enter');
    img.alt=online.has(username) ? 'Online' : 'Offline';
    const name=document.createElement('h3'); name.textContent=username;
    const points=document.createElement('h4'); points.textContent=`${room.scores?.[username] || 0} pts`;
    status.append(img,name,points); return status;
  });
  const playerCapacity = Math.max(0, room.capacity - 1);
  const emptySeats = Math.max(0, playerCapacity - ranking.length);
  for (let seat = 0; seat < emptySeats; seat++) {
    const placeholder=document.createElement('div');
    placeholder.className='player_status player_status_placeholder';
    placeholder.setAttribute('aria-label', 'Empty player slot');
    const img=document.createElement('img');
    img.src='user_image_30opacity.png';
    img.alt='Empty player slot';
    const name=document.createElement('h3'); name.textContent=' ';
    const points=document.createElement('h4'); points.textContent=' ';
    placeholder.append(img,name,points);
    statusCards.push(placeholder);
  }
  if (pointsBox) pointsBox.replaceChildren(...statusCards);
  if (pointsBox) pointsBox.querySelectorAll('.player_status').forEach(card => {
    const old = oldPositions.get(card.dataset.username);
    if (!old) return;
    const next = card.getBoundingClientRect();
    const dx = old.left - next.left;
    const dy = old.top - next.top;
    if ((dx || dy) && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) card.animate([{transform:`translate(${dx}px, ${dy}px)`},{transform:'translate(0, 0)'}], {duration:220, easing:'ease-out'});
  });
  playersBox?.querySelectorAll('[data-username]').forEach(card => {
    const old = oldLobbyPositions.get(card.dataset.username);
    if (!old) return;
    const next = card.getBoundingClientRect();
    const dx = old.left - next.left;
    const dy = old.top - next.top;
    if ((dx || dy) && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      card.animate([{transform:`translate(${dx}px, ${dy}px)`}, {transform:'translate(0, 0)'}], {duration:220, easing:'ease-out'});
    }
  });
}
window.addEventListener('room-presence-change', () => { if (currentRoom) renderPlayers(currentRoom); });
async function refreshRoom() {
  if (leavingRoomPage || roomCheckPending || document.hidden) return;
  if (!roomId || localStorage.getItem('trivia_room_id') !== roomId) { returnToRoomSelection(); return; }
  roomCheckPending = true;
  try {
    const room = await api.roomSnapshot(`/rooms/${encodeURIComponent(roomId)}`);
    if (room.end_message) { finishGame(room.end_message); return; }
    currentRoom = room;
    document.getElementById('room_id').textContent = room.id;
    statusBox.classList.remove('is_error');
    statusBox.textContent = `${room.name} · ${room.players.length}/${room.capacity} players`;
    const {server_time, ...displayState} = room;
    const displayKey = JSON.stringify(displayState);
    if (displayKey !== lastRoomDisplay) {
      lastRoomDisplay = displayKey;
      renderPlayers(room);
    }
    deleteButton.hidden = !room.is_admin;
    leaveButton.hidden = room.is_admin;
  } catch (error) {
    if (error.status === 404) {
      returnToRoomSelection('تم حدف الروم من قبل ادمن الروم');
      return;
    }
    if (error.status === 403) {
      returnToRoomSelection('تم طردك من الروم');
      return;
    }
    statusBox.classList.add('is_error');
    statusBox.textContent = error.status===404 ? 'This room no longer exists.' : error.message;
    deleteButton.hidden=true;
  } finally {
    roomCheckPending = false;
  }
}
deleteButton.addEventListener('click', async () => {
  if (!confirm('متأكد من انهاء اللعبة ؟ سيتم إعلان الفائز')) return;
  try {
    const result = await api.room(`/rooms/${encodeURIComponent(roomId)}`, 'DELETE');
    finishGame(result.end_message);
  }
  catch (error) { statusBox.textContent=error.status===403 ? 'Only the room admin can delete it.' : error.message; }
});
leaveButton.addEventListener('click', async () => {
  if (!confirm('Leave this room?')) return;
  leaveButton.disabled = true;
  try {
    const result = await api.room(`/rooms/${encodeURIComponent(roomId)}/leave`, 'POST');
    clearRoomSession();
    statusBox.textContent = result.message;
    location.href = 'game_mode.html';
  } catch (error) {
    statusBox.textContent = error.status === 404 ? 'This room no longer exists.' : error.message;
    leaveButton.disabled = false;
  }
});
refreshRoom();
setInterval(refreshRoom, 3000);
window.addEventListener('pageshow', refreshRoom);
window.addEventListener('online', refreshRoom);
window.addEventListener('focus', refreshRoom);
window.addEventListener('storage', event => {
  if (event.key === 'trivia_room_id' && event.newValue !== roomId) returnToRoomSelection();
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') refreshRoom();
});
