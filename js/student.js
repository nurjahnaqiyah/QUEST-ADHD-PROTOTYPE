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
  answered = false;
  document.getElementById('categoryView').classList.add('hidden');
  document.getElementById('studentSummary').classList.add('hidden');
  document.getElementById('quizBox').classList.remove('hidden');
  document.getElementById('activeCategoryBadge').textContent = t(category);
  document.getElementById('feedbackText').textContent = '';
  document.getElementById('breakPanel').classList.add('hidden');
  renderQuestion();
}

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

function checkAnswer(selectedIndex) {
  if (answered || !activeQuests[currentQuestIndex]) return;
  answered = true;
  clearInterval(gentleTimerInterval);
  gentleTimerInterval = null;
  gentleTimerPaused = false;
  document.getElementById('gentleTimerStatus').classList.add('hidden');
  const mission = activeQuests[currentQuestIndex];
  const correct = selectedIndex === mission.answerIndex;
  const feedback = document.getElementById('feedbackText');
  document.querySelectorAll('.answer-button').forEach((button, index) => {
    button.disabled = true;
    if (index === mission.answerIndex) button.classList.add('answer-correct');
    else if (index === selectedIndex) button.classList.add('answer-try');
  });
  if (correct) {
    points += 10;
    sessionScore += 10;
    sessionCorrect += 1;
    localStorage.setItem(getUserPointsKey(currentUser), String(points));
    document.getElementById('studentPoints').textContent = points;
    feedback.textContent = t('correct');
    feedback.className = 'feedback feedback-correct';
    playSound('correct');
  } else {
    sessionWrong += 1;
    feedback.textContent = t('tryNext');
    feedback.className = 'feedback feedback-try';
    playSound('try');
  }
  saveProgress(localize(mission.question), correct);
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

function showStudentSummary() {
  const percent = Math.round((sessionCorrect / activeQuests.length) * 100);
  document.getElementById('quizBox').classList.add('hidden');
  document.getElementById('studentSummary').classList.remove('hidden');
  document.getElementById('summaryHeading').textContent = percent === 100 ? t('perfectHeading') : t('goodHeading');
  document.getElementById('sumMessage').textContent = t('encouragement');
  document.getElementById('sumScore').textContent = `+${sessionScore} ⭐`;
  document.getElementById('progressBar').style.width = `${percent}%`;
  document.getElementById('summaryStats').textContent = t('stats').replace('{correct}', sessionCorrect).replace('{total}', activeQuests.length);
  playSound('complete');
  if (percent === 100 && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) launchConfetti();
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
    gentleTimerPaused = false;
    runGentleTimer();
  }
}

function saveProgress(task, correct) {
  reports.unshift({
    student: currentUser,
    task,
    status: correct ? 'correct' : 'try',
    score: correct ? 10 : 0,
    time: new Date().toISOString()
  });
  persist('quest_reports', reports);
}

function updateStartButton() {
  const button = document.getElementById('startQuizBtn');
  if (!button.classList.contains('hidden')) {
    button.textContent = currentQuestIndex >= activeQuests.length ? t('missionComplete') : currentQuestIndex === 0 ? t('startMission') : t('nextQuestion');
  }
}
