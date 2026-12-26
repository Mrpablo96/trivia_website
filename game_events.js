// Announcements are created by the server after the action is accepted.
const eventRoomId = localStorage.getItem('trivia_room_id');

function questionDetails(path) {
  const match = path.match(/(?:^|\/)([1-5])_(200|400|600|800|1000)(?:_(2))?\.html$/);
  return match ? {category:Number(match[1]), points:Number(match[2]), copy:match[3] ? 2 : 1} : null;
}

function showEventError(error) {
  const status = document.getElementById('lobby_message');
  if (status) status.textContent = error.message;
  else alert(error.message);
}

document.querySelectorAll('.keys a[href]').forEach(link => {
  const details = questionDetails(new URL(link.href).pathname);
  if (!details) return;
  link.addEventListener('click', async event => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (!eventRoomId) return;
    try {
      const room = await api.room(`/rooms/${encodeURIComponent(eventRoomId)}`);
      if (!room.is_turn) {
        setQuestionInteraction(false);
        return;
      }
      await api.room(`/rooms/${encodeURIComponent(eventRoomId)}/events/question`, 'POST', details);
      location.href = link.href;
    } catch (error) { showEventError(error); }
  });
});

const currentQuestion = questionDetails(location.pathname);
let selectedOption = null;
let answerPending = false;
if (currentQuestion) document.getElementById('confirm_button')?.addEventListener('click', event => {
  event.preventDefault();
  if (!selectedOption) {
    showEventError(new Error('اختر إجابة أولاً'));
    return;
  }
  const status = document.getElementById('lobby_message');
  if (status) status.textContent = 'تم اختيار الإجابة، انتظر قرار الأدمن';
});
if (currentQuestion) document.querySelectorAll('.button_grid .answer').forEach(answer => {
  const button = answer.querySelector('button');
  const option = answer.querySelector('span')?.textContent.trim().replace(':', '');
  if (!button || !['A','B','C','D'].includes(option)) return;
  button.addEventListener('click', async () => {
    if (!eventRoomId || button.disabled || answerPending || selectedOption === option) return;
    answerPending = true;
    try {
      await api.room(`/rooms/${encodeURIComponent(eventRoomId)}/events/answer`, 'POST', {...currentQuestion, option});
      selectedOption = option;
      document.querySelectorAll('.button_grid .answer button').forEach(candidate => {
        candidate.setAttribute('aria-pressed', String(candidate === button));
      });
    } catch (error) { showEventError(error); }
    finally { answerPending = false; }
  });
});
