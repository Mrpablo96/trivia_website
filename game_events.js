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

// Keep English names and numbers in their own left-to-right runs inside Arabic text.
function isolateLatinText(element) {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) {
    if (!walker.currentNode.parentElement.closest('bdi, script, style')) nodes.push(walker.currentNode);
  }
  for (const node of nodes) {
    const text = node.textContent;
    const matches = [...text.matchAll(/[A-Za-z0-9]+(?:[ ._-][A-Za-z0-9]+)*/g)];
    if (!matches.length) continue;
    const fragment = document.createDocumentFragment();
    let end = 0;
    for (const match of matches) {
      fragment.append(text.slice(end, match.index));
      const run = document.createElement('bdi');
      run.dir = 'ltr';
      run.textContent = match[0];
      fragment.append(run);
      end = match.index + match[0].length;
    }
    fragment.append(text.slice(end));
    node.replaceWith(fragment);
  }
}

if (currentQuestion && [1, 4].includes(currentQuestion.category)) {
  document.querySelector('.trivia')?.classList.add('mixed_question');
  document.querySelectorAll('.trivia h1, .trivia h3, .button_grid .answer button').forEach(element => {
    element.dir = /[\u0600-\u06ff]/.test(element.textContent) ? 'rtl' : 'auto';
    isolateLatinText(element);
  });
}
if (location.pathname.endsWith('/trivia.html')) {
  const category = document.querySelector('.keys #catagory');
  if (category) {
    category.dir = 'rtl';
    isolateLatinText(category);
  }
}
let answerPending = false;
window.applyConfirmedAnswer = option => {
  window.confirmedAnswer = option || null;
  document.querySelectorAll('.button_grid .answer').forEach(answer => {
    const label = answer.querySelector('span')?.textContent.trim().replace(':', '');
    answer.querySelector('button')?.setAttribute('aria-pressed', String(Boolean(option) && label === option));
  });
};
if (currentQuestion) document.querySelectorAll('.button_grid .answer').forEach(answer => {
  const button = answer.querySelector('button');
  const option = answer.querySelector('span')?.textContent.trim().replace(':', '');
  if (!button || !['A','B','C','D'].includes(option)) return;
  button.addEventListener('click', async () => {
    if (!eventRoomId || button.disabled || answerPending || window.confirmedAnswer) return;
    if (!confirm('هل ترغب في تأكيد الاجابة ؟ لايمكن التراجع عن القرار لاحقا')) return;
    answerPending = true;
    try {
      await api.room(`/rooms/${encodeURIComponent(eventRoomId)}/events/answer`, 'POST', {...currentQuestion, option});
      window.applyConfirmedAnswer(option);
      setQuestionInteraction(true);
    } catch (error) { showEventError(error); }
    finally { answerPending = false; }
  });
});
