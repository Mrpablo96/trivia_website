requireLogin();
const soundFiles = {
  denied: 'denied.mp3', leave: 'leave.mp3', points: 'join.mp3',
  admin: 'admin.mp3', message: 'message.mp3', join: 'join.mp3', wrong: 'wrong.mp3', finish: 'finish.mp3'
};
let soundContext;
const soundBuffers = new Map();
let soundEnableButton;
function initializeSounds() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;
  soundContext = new AudioContextClass();
  soundEnableButton = document.createElement('button');
  soundEnableButton.type = 'button';
  soundEnableButton.className = 'sound_enable_button';
  soundEnableButton.textContent = 'تفعيل الصوت';
  soundEnableButton.addEventListener('click', unlockSounds);
  document.querySelector('.message_area')?.before(soundEnableButton);
  const update = () => { soundEnableButton.hidden = soundContext.state === 'running'; };
  soundContext.addEventListener('statechange', update);
  update();
}
function unlockSounds() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;
  soundContext ||= new AudioContextClass();
  if (soundContext.state === 'suspended') {
    soundContext.resume().then(playPendingJoin).catch(() => {});
  } else playPendingJoin();
}
function playPendingJoin() {
  if (sessionStorage.getItem('trivia_join_sound') === '1') {
    sessionStorage.removeItem('trivia_join_sound');
    playGameSound('join');
  }
}
async function playGameSound(name) {
  if (!soundFiles[name] || !soundContext) return;
  try {
    if (soundContext.state !== 'running') {
      await Promise.race([soundContext.resume(), new Promise(resolve => setTimeout(resolve, 1000))]);
      if (soundContext.state !== 'running') return;
    }
    const file = soundFiles[name];
    if (!soundBuffers.has(file)) {
      const loading = fetch(`sounds/${file}`).then(response => {
        if (!response.ok) throw new Error('Sound unavailable');
        return response.arrayBuffer();
      }).then(bytes => soundContext.decodeAudioData(bytes));
      soundBuffers.set(file, loading);
      loading.catch(() => soundBuffers.delete(file));
    }
    const buffer = await soundBuffers.get(file);
    const source = soundContext.createBufferSource();
    const volume = soundContext.createGain();
    volume.gain.value = 0.5;
    source.buffer = buffer;
    source.connect(volume).connect(soundContext.destination);
    source.start();
  } catch {}
}
document.addEventListener('pointerdown', unlockSounds, {capture:true});
document.addEventListener('keydown', unlockSounds, {capture:true});
initializeSounds();
function finishGame(message) {
  if (window.gameFinishing || !message) return;
  window.gameFinishing = true;
  playGameSound('finish');
  setTimeout(() => {
    clearRoomSession();
    alert(message);
    location.replace('game_mode.html');
  }, 400);
}
const chatList = document.getElementById('chat_messages');
const chatInput = document.querySelector('.message_area input');
const sendButton = document.getElementById('send_button');
const imageButton = document.createElement('button');
imageButton.type = 'button';
imageButton.id = 'send_image_button';
imageButton.textContent = 'ارسال صورة';
imageButton.hidden = true;
const imagePicker = document.createElement('input');
imagePicker.type = 'file';
imagePicker.accept = 'image/png,image/jpeg,image/webp';
imagePicker.hidden = true;
sendButton?.after(imageButton, imagePicker);
const roomCode = localStorage.getItem('trivia_room_id');
const roomRecovery = document.createElement('div');
roomRecovery.className = 'room_recovery';
roomRecovery.hidden = true;
const recoveryText = document.createElement('p');
recoveryText.textContent = 'تعذر الاتصال بالسيرفر. يمكنك العودة لاختيار الروم والمحاولة لاحقاً.';
const recoveryButton = document.createElement('button');
recoveryButton.type = 'button';
recoveryButton.textContent = 'العودة لاختيار الروم';
recoveryButton.addEventListener('click', () => {
  clearRoomSession();
  location.replace('game_mode.html');
});
roomRecovery.append(recoveryText, recoveryButton);
document.querySelector('.message_area')?.before(roomRecovery);
let chatSocket;
let reconnectTimer;
window.onlineRoomPlayers = new Set();

function setQuestionInteraction(canPlay) {
  document.querySelectorAll('.keys a[href]').forEach(link => {
    const enabled = canPlay && !['correct', 'wrong'].includes(link.dataset.result) && link.dataset.blocked !== 'true';
    link.inert = false;
    link.tabIndex = enabled ? 0 : -1;
    link.setAttribute('aria-disabled', String(!enabled));
    link.querySelectorAll('button').forEach(button => { button.disabled = !enabled; });
  });
  document.querySelectorAll('.button_grid button, #confirm_button').forEach(button => {
    button.disabled = !canPlay || Boolean(window.confirmedAnswer);
  });
  document.querySelectorAll('a:has(#confirm_button)').forEach(link => {
    link.inert = !canPlay;
  });
}
setQuestionInteraction(false);
document.addEventListener('click', event => {
  const link = event.target.closest('.keys a[aria-disabled="true"]');
  const answer = event.target.closest('.button_grid .answer');
  if (link || answer?.querySelector('button:disabled')) {
    event.preventDefault();
    event.stopPropagation();
    playGameSound('denied');
  }
}, true);
document.addEventListener('auxclick', event => {
  if (event.target.closest('.keys a[aria-disabled="true"]')) {
    event.preventDefault();
    playGameSound('denied');
  }
}, true);
if (chatInput) chatInput.disabled = true;
if (sendButton) sendButton.disabled = true;

const pageName = location.pathname.split('/').pop();
const questionPage = /^[1-5]_(200|400|600|800|1000)(_2)?\.html$/.test(pageName);
const boardPage = pageName === 'trivia.html';
let timerState = null;
let timerDisplay;
if (questionPage) {
  timerDisplay = document.createElement('div');
  timerDisplay.className = 'question_timer';
  timerDisplay.setAttribute('role', 'timer');
  timerDisplay.dir = 'rtl';
  const timerAnchor = document.querySelector('.trivia .category_image') || document.querySelector('.trivia h3, .trivia h1');
  timerAnchor?.insertAdjacentElement('afterend', timerDisplay);
}

function updateQuestionTimer() {
  if (!timerState || !timerDisplay) return;
  const {deadline, offset, confirmed} = timerState;
  if (confirmed) {
    timerDisplay.textContent = 'تم تأكيد الإجابة، بانتظار قرار الأدمن';
    return;
  }
  if (!deadline) {
    timerDisplay.textContent = '';
    return;
  }
  const seconds = Math.max(0, Math.ceil(deadline - (Date.now() / 1000 + offset)));
  timerDisplay.textContent = seconds > 0
    ? `الوقت المتبقي: ${seconds} ثانية`
    : 'انتهى الوقت، بانتظار قرار الأدمن';
  timerDisplay.classList.toggle('timer_expired', seconds === 0);
  if (seconds === 0) {
    setQuestionInteraction(false);
    if (!timerState.isAdmin) {
      chatInput.disabled = true;
      sendButton.disabled = true;
    }
  }
}

function canUseTurn(room) {
  if (!room.is_turn) return false;
  if (room.answer_confirmed || !room.question_deadline || !timerState) return true;
  return Date.now() / 1000 + timerState.offset < room.question_deadline;
}

function syncLiveQuestion(room) {
  if (!boardPage && !questionPage) return;
  if (boardPage) {
    const heading = document.querySelector('.trivia h1');
    if (heading) {
      heading.setAttribute('aria-live', 'polite');
      heading.dir = 'rtl';
      heading.textContent = !room.is_turn ? (room.active_username
        ? `دور الاعب : ${room.active_username} , انتظر دورك للاجابة`
        : 'انتظر دورك للاجابة')
        : '! دورك اختر سؤال';
    }
  }
  if (boardPage) document.querySelectorAll('.keys a[href]').forEach(link => {
    const filename = new URL(link.href).pathname.split('/').pop();
    const result = room.question_results?.[filename];
    link.dataset.blocked = 'false';
    const points = Number(filename.split('_')[1]?.split('.')[0]);
    const button = link.querySelector('button');
    if (button && Number.isFinite(points)) {
      button.textContent = String(points);
    }
    if (result === 'correct' || result === 'wrong') {
      link.dataset.result = result;
      link.title = result === 'correct' ? 'إجابة صحيحة' : 'إجابة خاطئة';
    } else {
      delete link.dataset.result;
      link.removeAttribute('title');
    }
  });
  if (boardPage) setQuestionInteraction(room.is_turn === true);
  const live = room.current_question;
  if (live && /^[1-5]_(200|400|600|800|1000)(_2)?\.html$/.test(live)) {
    if (pageName !== live) location.replace(live);
  } else if (questionPage) {
    location.replace('trivia.html');
  }
  if (questionPage) {
    timerState = {
      deadline: room.question_deadline,
      offset: room.server_time - Date.now() / 1000,
      confirmed: room.answer_confirmed,
      isAdmin: room.is_admin
    };
    window.applyConfirmedAnswer?.(room.selected_option);
    updateQuestionTimer();
  }
}
if (questionPage) setInterval(updateQuestionTimer, 200);

function formatSystemMessage(element, content) {
  element.dir = 'rtl';
  const segments = /"[^"\n]*"|[A-Za-z0-9]+(?:[ _.-][A-Za-z0-9]+)*/g;
  let end = 0;
  for (const match of content.matchAll(segments)) {
    element.append(document.createTextNode(content.slice(end, match.index)));
    const isolated = document.createElement('bdi');
    isolated.dir = 'auto';
    isolated.textContent = match[0];
    element.append(isolated);
    end = match.index + match[0].length;
  }
  element.append(document.createTextNode(content.slice(end)));
}

function addChatMessage(message) {
  const row = document.createElement('article');
  row.className = 'chat_message';
  const avatar = document.createElement('img');
  avatar.src = message.is_system ? 'announcment.png' : message.is_admin ? 'admin2.png' : 'user_icon.png'; avatar.alt = '';
  if (message.is_system) row.classList.add('system_message');
  if (message.is_admin) avatar.classList.add('chat_admin_avatar');
  const body = document.createElement('div'); body.className = 'chat_message_body';
  const heading = document.createElement('div'); heading.className = 'chat_message_heading';
  const name = document.createElement('strong'); name.dir = 'auto'; name.textContent = message.username;
  const time = document.createElement('time');
  const date = new Date(message.created_at);
  time.dateTime = message.created_at;
  time.textContent = date.toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'});
  const content = document.createElement('p');
  if (message.is_system) formatSystemMessage(content, message.content);
  else { content.dir = 'auto'; content.textContent = message.content; }
  heading.append(name, time); body.append(heading);
  if (message.image && /^data:image\/(png|jpeg|webp);base64,/.test(message.image)) {
    const image = document.createElement('img');
    image.className = 'chat_shared_image';
    image.alt = 'صورة مرسلة من الأدمن';
    image.src = message.image;
    body.append(image);
  } else body.append(content);
  row.append(avatar, body);
  chatList.append(row); chatList.scrollTop = chatList.scrollHeight;
}

async function connectChat() {
  if (!roomCode || !chatList) return;
  try { await api.roomSnapshot(`/rooms/${encodeURIComponent(roomCode)}`); }
  catch {
    clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(connectChat, 5000);
    return;
  }
  const token = localStorage.getItem('trivia_token');
  if (!token) { location.href = 'log_in.html'; return; }
  const scheme = API_BASE_URL.startsWith('https:') ? 'wss:' : 'ws:';
  const socketUrl = `${scheme}//${new URL(API_BASE_URL).host}/rooms/${encodeURIComponent(roomCode)}/chat?token=${encodeURIComponent(token)}`;
  chatSocket = new WebSocket(socketUrl);
  chatSocket.addEventListener('message', event => {
    const data = JSON.parse(event.data);
    if (data.type === 'history') {
      chatList.replaceChildren();
      data.messages.forEach(addChatMessage);
    } else if (data.type === 'message') {
      addChatMessage(data);
      if (!data.is_system) playGameSound(data.is_admin ? 'admin' : 'message');
    }
    else if (data.type === 'game_sound') playGameSound(data.sound);
    else if (data.type === 'game_ended') finishGame(data.message);
    else if (data.type === 'error') {
      const status = document.getElementById('lobby_message');
      if (status) {
        status.classList.add('is_error');
        status.textContent = data.detail;
      }
    }
    else if (data.type === 'presence_snapshot') {
      window.onlineRoomPlayers = new Set(data.online);
      window.dispatchEvent(new Event('room-presence-change'));
    } else if (data.type === 'presence') {
      if (data.online) window.onlineRoomPlayers.add(data.username);
      else window.onlineRoomPlayers.delete(data.username);
      window.dispatchEvent(new Event('room-presence-change'));
    }
  });
  chatSocket.addEventListener('close', event => {
    if (window.gameFinishing || event.code === 4410) return;
    if (event.code === 4404) {
      if (!window.roomRemovalNoticeShown) {
        window.roomRemovalNoticeShown = true;
        alert('تم حدف الروم من قبل ادمن الروم');
      }
      localStorage.removeItem('trivia_room_id');
      location.href = 'game_mode.html';
      return;
    }
    if (event.code === 4403) {
      if (!window.roomRemovalNoticeShown) {
        window.roomRemovalNoticeShown = true;
        alert('تم طردك من الروم');
      }
      localStorage.removeItem('trivia_room_id');
      location.href = 'game_mode.html';
      return;
    }
    reconnectTimer = setTimeout(connectChat, 2500);
  });
}

let permissionRefreshPending = false;
async function refreshTurnPermission() {
  if (!roomCode || permissionRefreshPending || document.hidden) return;
  permissionRefreshPending = true;
  try {
    const room = await api.roomSnapshot(`/rooms/${encodeURIComponent(roomCode)}`);
    roomRecovery.hidden = true;
    if (room.end_message) { finishGame(room.end_message); return; }
    syncLiveQuestion(room);
    const canPlay = canUseTurn(room);
    const canChat = room.can_chat === true;
    imageButton.hidden = !room.is_admin;
    chatInput.disabled = !canChat;
    sendButton.disabled = !canChat;
    chatInput.placeholder = canChat ? 'اكتب رسالتك...' : 'انتظر حتى يعطيك المشرف الدور';
    setQuestionInteraction(canPlay);
  } catch (error) {
    roomRecovery.hidden = Boolean(error.status);
    setQuestionInteraction(false);
    chatInput.disabled = true;
    sendButton.disabled = true;
    imageButton.hidden = true;
  } finally {
    permissionRefreshPending = false;
  }
}

function sendChatMessage() {
  const content = chatInput.value.trim();
  if (!content) return;
  if (!chatSocket || chatSocket.readyState !== WebSocket.OPEN) return;
  chatSocket.send(JSON.stringify({content}));
  chatInput.value = '';
  chatInput.focus();
}

sendButton?.addEventListener('click', sendChatMessage);
imageButton.addEventListener('click', () => imagePicker.click());
imagePicker.addEventListener('change', () => {
  const file = imagePicker.files[0];
  imagePicker.value = '';
  if (!file || imageButton.hidden) return;
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
    alert('اختر صورة PNG أو JPEG أو WebP بحجم لا يتجاوز 2 MB');
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    if (!imageButton.hidden && chatSocket?.readyState === WebSocket.OPEN)
      chatSocket.send(JSON.stringify({image: reader.result}));
    else alert('تعذر إرسال الصورة. تحقق من اتصال الشات.');
  };
  reader.onerror = () => alert('تعذر قراءة الصورة.');
  reader.readAsDataURL(file);
});
chatInput?.addEventListener('keydown', event => {
  if (event.key === 'Enter') { event.preventDefault(); sendChatMessage(); }
});
window.addEventListener('beforeunload', () => { clearTimeout(reconnectTimer); chatSocket?.close(); });
connectChat();
refreshTurnPermission();
setInterval(refreshTurnPermission, 3000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refreshTurnPermission();
});
