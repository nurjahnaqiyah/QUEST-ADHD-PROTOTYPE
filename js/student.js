// Refresh the shared bank so newly added lesson sets appear during class.
async function refreshStudentContent() {
  if (currentRole !== 'student') return false;
  try {
    const [missionResult, categoryResult] = await Promise.all([
      apiRequest('/api/missions'),
      apiRequest('/api/categories')
    ]);
    quests = missionResult.missions;
    categories = categoryResult.categories;
    renderCategories();
    if (selectedCategory && !document.getElementById('lessonSetView').classList.contains('hidden')) {
      renderLessonSets();
    }
    return true;
  } catch (error) {
    window.alert(error.message);
    return false;
  }
}

// Choosing a path opens its available lesson and session sets.
async function selectCategory(category) {
  if (!await refreshStudentContent()) return;
  if (!quests.some(quest => quest.category === category)) {
    window.alert(t('noQuestions'));
    return;
  }
  selectedCategory = category;
  selectedLessonSet = null;
  reviewMode = false;
  renderLessonSets();
  document.getElementById('categoryView').classList.add('hidden');
  document.getElementById('lessonSetView').classList.remove('hidden');
  document.getElementById('studentSummary').classList.add('hidden');
  document.getElementById('quizBox').classList.add('hidden');
}

function renderLessonSets() {
  const container = document.getElementById('lessonSetList');
  const title = document.getElementById('lessonSetsTitle');
  if (!container || !selectedCategory) return;
  title.textContent = `${t('lessonSetsFor')} ${categoryLabel(selectedCategory)}`;
  container.replaceChildren();

  const reviewControls = document.getElementById('reviewModeControls');
  const reviewButton = document.getElementById('reviewModeToggle');
  const reviewNote = document.getElementById('reviewModeNote');
  const completedCount = quests.filter(mission =>
    mission.category === selectedCategory && mission.completed
  ).length;
  reviewControls.classList.toggle('hidden', completedCount === 0);
  reviewButton.textContent = `🔁 ${t(reviewMode ? 'returnToUnanswered' : 'reviewCompletedQuestions')}`;
  reviewButton.setAttribute('aria-pressed', String(reviewMode));
  reviewNote.textContent = t('reviewModeNote');
  reviewNote.classList.toggle('hidden', !reviewMode);

  const sets = new Map();
  quests.filter(mission => mission.category === selectedCategory).forEach(mission => {
    const name = mission.lessonSet || 'Lesson 1';
    if (!sets.has(name)) sets.set(name, []);
    sets.get(name).push(mission);
  });
  if (!sets.size) {
    const empty = document.createElement('p');
    empty.className = 'empty-note';
    empty.textContent = t('noLessonSets');
    container.appendChild(empty);
    return;
  }

  sets.forEach((missions, lessonSet) => {
    const remaining = missions.filter(mission => !mission.completed);
    const completed = missions.filter(mission => mission.completed);
    if (reviewMode && !completed.length) return;

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cat-card cat-custom lesson-set-card';
    button.dataset.lessonSet = lessonSet;
    button.disabled = !reviewMode && remaining.length === 0;
    if (button.disabled) button.classList.add('lesson-set-complete');

    const icon = document.createElement('span');
    icon.className = 'cat-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = reviewMode ? '🔁' : button.disabled ? '✅' : '📚';
    const name = document.createElement('strong');
    name.textContent = lessonSet;
    const progress = document.createElement('small');
    progress.textContent = reviewMode
      ? t('reviewQuestionCount').replace('{count}', completed.length)
      : button.disabled
        ? t('lessonSetComplete')
        : t('lessonSetProgress')
          .replace('{remaining}', remaining.length)
          .replace('{total}', missions.length);
    button.append(icon, name, progress);
    container.appendChild(button);
  });
}

function toggleReviewMode() {
  reviewMode = !reviewMode;
  renderLessonSets();
}

function selectLessonSet(lessonSet) {
  const missions = quests.filter(quest =>
    quest.category === selectedCategory && quest.lessonSet === lessonSet &&
    (reviewMode ? quest.completed : !quest.completed)
  );
  if (!missions.length) {
    renderLessonSets();
    return;
  }

  selectedLessonSet = lessonSet;
  activeQuests = missions;
  currentQuestIndex = 0;
  sessionCorrect = 0;
  sessionWrong = 0;
  sessionScore = 0;
  sessionPending = 0;
  activeLearningSessionId = createAttemptRequestId();
  answered = false;
  document.getElementById('categoryView').classList.add('hidden');
  document.getElementById('lessonSetView').classList.add('hidden');
  document.getElementById('studentSummary').classList.add('hidden');
  document.getElementById('quizBox').classList.remove('hidden');
  document.getElementById('activeCategoryBadge').textContent = `${categoryLabel(selectedCategory)} · ${lessonSet}`;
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
  if (result.correct) mission.completed = true;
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
  if (result.correct) {
    const mission = quests.find(saved => saved.id === attempt.missionId);
    if (mission) mission.completed = true;
    if (!document.getElementById('lessonSetView').classList.contains('hidden')) renderLessonSets();
  }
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
    updateRetryMissedButton();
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
  updateRetryMissedButton();
  updateStudentSummary();
  document.getElementById('quizBox').classList.add('hidden');
  document.getElementById('studentSummary').classList.remove('hidden');
  playSound('complete');
  if (sessionPending === 0 && sessionCorrect === activeQuests.length &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches) launchConfetti();
}

function updateRetryMissedButton() {
  document.getElementById('retryMissedButton').classList.toggle(
    'hidden',
    reviewMode || sessionWrong === 0 || sessionPending > 0
  );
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

function retryMissedQuestions() {
  if (selectedCategory && selectedLessonSet) selectLessonSet(selectedLessonSet);
  else backToCategories();
}

function backToCategories() {
  clearInterval(gentleTimerInterval);
  gentleTimerInterval = null;
  gentleTimerPaused = false;
  document.getElementById('quizBox').classList.add('hidden');
  document.getElementById('lessonSetView').classList.add('hidden');
  document.getElementById('studentSummary').classList.add('hidden');
  document.getElementById('categoryView').classList.remove('hidden');
  document.getElementById('breakPanel').classList.add('hidden');
  document.getElementById('feedbackText').textContent = '';
  selectedCategory = null;
  selectedLessonSet = null;
  reviewMode = false;
  activeQuests = [];
  refreshStudentContent();
}

function backToLessonSets() {
  clearInterval(gentleTimerInterval);
  gentleTimerInterval = null;
  gentleTimerPaused = false;
  document.getElementById('quizBox').classList.add('hidden');
  document.getElementById('studentSummary').classList.add('hidden');
  document.getElementById('lessonSetView').classList.remove('hidden');
  document.getElementById('categoryView').classList.add('hidden');
  document.getElementById('breakPanel').classList.add('hidden');
  document.getElementById('feedbackText').textContent = '';
  activeQuests = [];
  refreshStudentContent();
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
