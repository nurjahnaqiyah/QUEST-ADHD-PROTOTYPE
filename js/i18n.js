function t(key) {
  return translations[language][key] || translations.en[key] || key;
}

function localize(value) {
  if (value && typeof value === 'object') return value[language] || value.ms || value.en || '';
  return value || '';
}

function applyLanguage() {
  document.documentElement.lang = language;
  document.getElementById('languageSelect').value = language;
  document.querySelectorAll('[data-i18n]').forEach(element => {
    const key = element.dataset.i18n;
    element.textContent = t(key);
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach(element => {
    element.placeholder = t(element.dataset.i18nPlaceholder);
  });
  document.getElementById('statusBadge').textContent = navigator.onLine ? t('online') : t('offline');
  document.getElementById('currentUserBadge').textContent = currentUser ? `👤 ${currentUser} · ${t(`role${currentRole[0].toUpperCase()}${currentRole.slice(1)}`)}` : '';
  if (selectedCategory) document.getElementById('activeCategoryBadge').textContent = t(selectedCategory);
  if (!document.getElementById('quizBox').classList.contains('hidden') && !answered) {
    const mission = activeQuests[currentQuestIndex];
    if (mission) {
      document.getElementById('questionText').textContent = localize(mission.question);
      document.getElementById('activeCategoryBadge').textContent = t(selectedCategory);
      document.querySelectorAll('.answer-button').forEach((button, index) => {
        button.textContent = localize(mission.options[index]);
      });
    }
  }
  const timerStatus = document.getElementById('gentleTimerStatus');
  if (!timerStatus.classList.contains('hidden')) {
    timerStatus.textContent = gentleTimerPaused
      ? t('timerPaused')
      : gentleTimerFinished
        ? t('timerGentleEnded')
        : t('timerRemaining').replace('{seconds}', gentleTimeLeft);
  }
  renderQuestList();
  renderReports();
  renderUsers();
  updateStartButton();
}

function updateNetworkStatus() {
  const badge = document.getElementById('statusBadge');
  badge.textContent = navigator.onLine ? t('online') : t('offline');
  badge.className = `badge ${navigator.onLine ? 'online' : 'offline'}`;
}

function getUserPointsKey(username) {
  return `quest_points_${username}`;
}
