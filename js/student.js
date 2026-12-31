// A learning path is a short sequence of missions filtered from the shared quest list.
function selectCategory(category) {
  const missions = quests.filter(quest => quest.category === category);
  if (!missions.length) {
    window.alert(t('noQuestions'));
    return;
  }
  selectedCategory = category;
  activeQuests = missions;
  currentQuestIndex = 0;
  sessionCorrect = 0;
  sessionWrong = 0;
  sessionScore = 0;
  sessionPending = 0;
  activeLearningSessionId = createAttemptRequestId();
  answered = false;
  document.getElementById('categoryView').classList.add('hidden');
  document.getElementById('studentSummary').classList.add('hidden');
  document.getElementById('quizBox').classList.remove('hidden');
  document.getElementById('activeCategoryBadge').textContent = categoryLabel(category);
  document.getElementById('feedbackText').textContent = '';
  document.getElementById('breakPanel').classList.add('hidden');
  renderQuestion();
}

// Build paths from categories with active missions.
function renderCategories() {
  const container = document.getElementById('categoryList');
  if (!container) return;
  container.replaceChildren();
  const icons = { math: '🔢', words: '🔤', focus: '🧩' };
  const classes = { math: 'cat-math', words: 'cat-words', focus: 'cat-focus' };
  categories.filter(category => category.missionCount > 0).forEach(category => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `cat-card ${classes[category.name] || 'cat-custom'}`;
    button.dataset.category = category.name;

    const icon = document.createElement('span');
    icon.className = 'cat-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = icons[category.name] || '📚';
    const name = document.createElement('strong');
    name.textContent = categoryLabel(category.name);
    button.append(icon, name);

    if (category.isBuiltIn) {
      const description = document.createElement('small');
      description.textContent = t(`${category.name}Desc`);
      button.appendChild(description);
    }
    container.appendChild(button);
  });
}

// Rebuild the current mission's answer buttons.
function renderQuestion() {
  if (!activeQuests.length || currentQuestIndex >= activeQuests.length) return;
  answered = false;
  const mission = activeQuests[currentQuestIndex];
  document.getElementById('questionText').textContent = localize(mission.question);
  document.getElementById('missionStep').textContent = `${currentQuestIndex + 1} / ${activeQuests.length}`;
  document.getElementById('missionProgress').style.width = `${(currentQuestIndex / activeQuests.length) * 100}%`;
  document.getElementById('feedbackText').textContent = '';
  document.getElementById('feedbackText').className = 'feedback';
  document.getElementById('optionsBox').replaceChildren();
  mission.options.forEach((option, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'answer-button';
    button.textContent = localize(option);
    button.addEventListener('click', () => checkAnswer(index));
    document.getElementById('optionsBox').appendChild(button);
  });
  document.getElementById('startQuizBtn').classList.add('hidden');
  startGentleTimer();
  document.getElementById('questionText').focus({ preventScroll: true });
}

function startGentleTimer() {
  clearInterval(gentleTimerInterval);
  gentleTimerInterval = null;
  const status = document.getElementById('gentleTimerStatus');
  if (!document.getElementById('gentleTimerToggle').checked) {
    status.classList.add('hidden');
    gentleTimerPaused = false;
    return;
  }
  gentleTimeLeft = 60;
  gentleTimerFinished = false;
  gentleTimerPaused = false;
  status.classList.remove('hidden');
  runGentleTimer();
}

// The timer is optional and never submits an answer or ends the mission.
function runGentleTimer() {
  const status = document.getElementById('gentleTimerStatus');
  status.textContent = t('timerRemaining').replace('{seconds}', gentleTimeLeft);
  gentleTimerInterval = window.setInterval(() => {
    gentleTimeLeft -= 1;
    if (gentleTimeLeft <= 0) {
      clearInterval(gentleTimerInterval);
      gentleTimerInterval = null;
      gentleTimerFinished = true;
      gentleTimerPaused = false;
      status.textContent = t('timerGentleEnded');
      return;
    }
    status.textContent = t('timerRemaining').replace('{seconds}', gentleTimeLeft);
  }, 1000);
}

function startQuest() {
  if (!activeQuests.length) return backToCategories();
  if (currentQuestIndex >= activeQuests.length) return showStudentSummary();
  renderQuestion();
}

async function checkAnswer(selectedIndex) {
  if (answered || !activeQuests[currentQuestIndex]) return;
  answered = true;
  clearInterval(gentleTimerInterval);
  gentleTimerInterval = null;
  gentleTimerPaused = false;
  document.getElementById('gentleTimerStatus').classList.add('hidden');
  const mission = activeQuests[currentQuestIndex];
  const feedback = document.getElementById('feedbackText');
  const answerButtons = [...document.querySelectorAll('.answer-button')];
  answerButtons.forEach(button => { button.disabled = true; });

  let requestId;
  try {
    requestId = createAttemptRequestId();
  } catch (error) {
    answered = false;
    answerButtons.forEach(button => { button.disabled = false; });
    feedback.textContent = error.message || t('pendingSaveFailed');
    feedback.className = 'feedback feedback-wrong';
    return;
  }

  // The server decides correctness; a stable request ID makes network retries safe.
  let result;
  try {
    result = await apiRequest('/api/attempts', {
      method: 'POST',
      body: { requestId, missionId: mission.id, selectedIndex, language }
    });
  } catch (error) {
    if (!error.status || error.status >= 500) {
      try {
        savePendingAttempt({
          userId: currentUserId,
          requestId,
          missionId: mission.id,
          selectedIndex,
          language,
          sessionId: activeLearningSessionId
        });
      } catch (storageError) {
        answered = false;
        answerButtons.forEach(button => { button.disabled = false; });
        feedback.textContent = storageError.message || t('pendingSaveFailed');
        feedback.className = 'feedback feedback-wrong';
        return;
      }
      sessionPending += 1;
      feedback.textContent = t('answerSavedPending');
      feedback.className = 'feedback feedback-pending';
      advanceAfterAnswer();
      if (navigator.onLine) syncPendingAttempts();
      return;
    }
    answered = false;
    answerButtons.forEach(button => { button.disabled = false; });
    feedback.textContent = t('saveAttemptFailed');
    feedback.className = 'feedback feedback-wrong';
    return;
  }

  answerButtons.forEach((button, index) => {
    if (index === result.correctIndex) button.classList.add('answer-correct');
    else if (index === selectedIndex) button.classList.add('answer-try');
  });
  recordAttemptResult(result);
  if (result.correct) {
    feedback.textContent = t('correct');
    feedback.className = 'feedback feedback-correct';
    playSound('correct');
  } else {
    feedback.textContent = t('tryNext');
    feedback.className = 'feedback feedback-try';
    playSound('try');
  }
  advanceAfterAnswer();
}

function recordAttemptResult(result) {
  points = Math.max(points, result.pointsTotal);
  document.getElementById('studentPoints').textContent = points;
  if (result.correct) {
    sessionScore += result.pointsEarned;
    sessionCorrect += 1;
  } else {
    sessionWrong += 1;
  }
}

// Apply synced results only to the session that queued them.
function applySyncedAttemptResult(result, attempt) {
  if (currentRole !== 'student' || attempt.userId !== currentUserId) return;
  points = Math.max(points, result.pointsTotal);
  document.getElementById('studentPoints').textContent = points;
  if (attempt.sessionId !== activeLearningSessionId) return;

  sessionPending = Math.max(0, sessionPending - 1);
  if (result.correct) {
    sessionScore += result.pointsEarned;
    sessionCorrect += 1;
  } else {
    sessionWrong += 1;
  }
  if (!document.getElementById('studentSummary').classList.contains('hidden')) {
    updateStudentSummary();
  }
}

function advanceAfterAnswer() {
  currentQuestIndex += 1;
  document.getElementById('missionProgress').style.width = `${(currentQuestIndex / activeQuests.length) * 100}%`;
  document.getElementById('startQuizBtn').textContent = currentQuestIndex >= activeQuests.length ? t('missionComplete') : t('nextQuestion');
  document.getElementById('startQuizBtn').classList.remove('hidden');
  document.getElementById('startQuizBtn').focus({ preventScroll: true });
}

function nextQuestion() {
  if (currentQuestIndex >= activeQuests.length) showStudentSummary();
  else startQuest();
}

// Session totals are separate from lifetime reports.
function showStudentSummary() {
  updateStudentSummary();
  document.getElementById('quizBox').classList.add('hidden');
  document.getElementById('studentSummary').classList.remove('hidden');
  playSound('complete');
  if (sessionPending === 0 && sessionCorrect === activeQuests.length &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches) launchConfetti();
}

function updateStudentSummary() {
  const checkedCount = sessionCorrect + sessionWrong;
  const percent = Math.round((sessionCorrect / activeQuests.length) * 100);
  const waitingForResults = sessionPending > 0;
  document.getElementById('summaryHeading').textContent = waitingForResults
    ? t('pendingHeading')
    : percent === 100 ? t('perfectHeading') : t('goodHeading');
  document.getElementById('sumMessage').textContent = waitingForResults
    ? t('pendingEncouragement')
    : t('encouragement');
  document.getElementById('sumScore').textContent = `+${sessionScore} ⭐`;
  document.getElementById('progressBar').style.width = `${
    waitingForResults
      ? Math.round(((checkedCount + sessionPending) / activeQuests.length) * 100)
      : percent
  }%`;
  document.getElementById('summaryStats').textContent = waitingForResults
    ? t('pendingStats')
      .replace('{correct}', sessionCorrect)
      .replace('{checked}', checkedCount)
      .replace('{pending}', sessionPending)
      .replace('{total}', activeQuests.length)
    : t('stats').replace('{correct}', sessionCorrect).replace('{total}', activeQuests.length);
}

function restartQuests() {
  if (selectedCategory) selectCategory(selectedCategory);
}

function backToCategories() {
  clearInterval(gentleTimerInterval);
  gentleTimerInterval = null;
  gentleTimerPaused = false;
  document.getElementById('quizBox').classList.add('hidden');
  document.getElementById('studentSummary').classList.add('hidden');
  document.getElementById('categoryView').classList.remove('hidden');
  document.getElementById('breakPanel').classList.add('hidden');
  document.getElementById('feedbackText').textContent = '';
  selectedCategory = null;
  activeQuests = [];
}

// Breaks pause the optional timer.
function toggleBreak() {
  const panel = document.getElementById('breakPanel');
  const openingBreak = panel.classList.contains('hidden');
  panel.classList.toggle('hidden');
  document.getElementById('breakButton').setAttribute('aria-expanded', String(openingBreak));
  if (openingBreak && gentleTimerInterval !== null) {
    clearInterval(gentleTimerInterval);
    gentleTimerInterval = null;
    gentleTimerPaused = true;
    document.getElementById('gentleTimerStatus').textContent = t('timerPaused');
  } else if (!openingBreak && gentleTimerPaused) {
    // Resume the timer at its remaining time.
    gentleTimerPaused = false;
    runGentleTimer();
  }
}

function updateStartButton() {
  const button = document.getElementById('startQuizBtn');
  if (!button.classList.contains('hidden')) {
    button.textContent = currentQuestIndex >= activeQuests.length ? t('missionComplete') : currentQuestIndex === 0 ? t('startMission') : t('nextQuestion');
  }
}
