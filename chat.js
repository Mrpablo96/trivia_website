requireLogin();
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
let chatSocket;
let reconnectTimer;
window.onlineRoomPlayers = new Set();

function setQuestionInteraction(canPlay) {
  document.querySelectorAll('.keys a[href]').forEach(link => {
    const enabled = canPlay && !['correct', 'wrong'].includes(link.dataset.result) && link.dataset.blocked !== 'true';
    link.inert = !enabled;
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
if (chatInput) chatInput.disabled = true;
if (sendButton) sendButton.disabled = true;

const pageName = location.pathname.split('/').pop();
const questionPage = /^[1-5]_(200|400|600|800|1000)(_2)?\.html$/.test(pageName);
const boardPage = pageName === 'trivia.html';
let timerState = null;
let timerDisplay;
let valueDisplay;
if (questionPage) {
  valueDisplay = document.createElement('div');
  valueDisplay.className = 'question_timer';
  valueDisplay.dir = 'rtl';
  document.querySelector('.trivia h3, .trivia h1')?.insertAdjacentElement('afterend', valueDisplay);
  timerDisplay = document.createElement('div');
  timerDisplay.className = 'question_timer';
  timerDisplay.setAttribute('role', 'timer');
  timerDisplay.dir = 'rtl';
  document.querySelector('.trivia h3, .trivia h1')?.insertAdjacentElement('afterend', timerDisplay);
}

function updateQuestionTimer() {
  if (!timerState || !timerDisplay) return;
  const {deadline, offset, confirmed, isAdmin} = timerState;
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
    if (!isAdmin) {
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
    const blocked = new Set(room.blocked_questions || []);
    const canSteal = Object.entries(room.question_results || {})
      .some(([question, result]) => result === 'retry' && !blocked.has(question));
    if (heading) {
      heading.setAttribute('aria-live', 'polite');
      heading.dir = 'rtl';
      heading.textContent = !room.is_turn ? (room.active_username
        ? `دور الاعب : ${room.active_username} , انتظر دورك للاجابة`
        : 'انتظر دورك للاجابة')
        : canSteal && room.steals_remaining > 0 ? '! لديك الفرصة لسرقة اجابة السؤال البرتقالي'
        : '! دورك اختر سؤال';
    }
  }
  if (boardPage) document.querySelectorAll('.keys a[href]').forEach(link => {
    const filename = new URL(link.href).pathname.split('/').pop();
    const result = room.question_results?.[filename];
    const hideOrange = result === 'retry' && room.steals_remaining === 0 && !room.is_admin;
    link.style.visibility = hideOrange ? 'hidden' : '';
    link.setAttribute('aria-hidden', String(hideOrange));
    link.dataset.blocked = String(hideOrange || (room.blocked_questions || []).includes(filename));
    const points = Number(filename.split('_')[1]?.split('.')[0]);
    const button = link.querySelector('button');
    if (button && Number.isFinite(points)) {
      button.textContent = String((room.discounted_questions || []).includes(filename) ? points / 2 : points);
    }
    if (result === 'correct' || result === 'wrong' || result === 'retry') {
      link.dataset.result = result;
      link.title = result === 'correct' ? 'إجابة صحيحة' : result === 'retry' ? 'محاولة أخرى متاحة' : 'إجابة خاطئة';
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
    if (valueDisplay) {
      valueDisplay.textContent = room.current_question_is_steal
        ? `قيمة السؤال بعد السرقة: ${room.current_question_value} نقطة` : '';
      valueDisplay.hidden = !room.current_question_is_steal;
    }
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
  try { await api.room(`/rooms/${encodeURIComponent(roomCode)}`); }
  catch { return; }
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
    } else if (data.type === 'message') addChatMessage(data);
    else if (data.type === 'error') {
      const status = document.getElementById('lobby_message');
      if (status) status.textContent = data.detail;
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

async function refreshTurnPermission() {
  if (!roomCode) return;
  try {
    const room = await api.room(`/rooms/${encodeURIComponent(roomCode)}`);
    syncLiveQuestion(room);
    const canPlay = canUseTurn(room);
    const canChat = room.is_admin || canPlay;
    imageButton.hidden = !room.is_admin;
    chatInput.disabled = !canChat;
    sendButton.disabled = !canChat;
    chatInput.placeholder = canChat ? 'اكتب رسالتك...' : 'انتظر حتى يعطيك المشرف الدور';
    setQuestionInteraction(canPlay);
  } catch {
    setQuestionInteraction(false);
    chatInput.disabled = true;
    sendButton.disabled = true;
    imageButton.hidden = true;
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
setInterval(refreshTurnPermission, 1500);
