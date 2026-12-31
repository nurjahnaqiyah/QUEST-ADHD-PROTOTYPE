// Use English as a fallback if a translation key is missing in the selected language.
function t(key) {
  return translations[language][key] || translations.en[key] || key;
}

function localize(value) {
  // Support bilingual starter text and single-language teacher text.
  if (value && typeof value === 'object') return value[language] || value.ms || value.en || '';
  return value || '';
}

function categoryLabel(name) {
  // Only built-in keys are translated; teacher-entered names stay exactly as entered.
  const category = categories.find(item => item.name === name);
  return category && category.isBuiltIn ? t(name) : name;
}

// Update labels and the current mission without restarting.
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
  // Refresh dynamic dashboard text too.
  updateNetworkStatus();
  document.getElementById('currentUserBadge').textContent = currentUser ? `👤 ${currentUser} · ${t(`role${currentRole[0].toUpperCase()}${currentRole.slice(1)}`)}` : '';
  const selectedPath = selectedCategory
    ? selectedLessonSet
      ? `${categoryLabel(selectedCategory)} · ${selectedLessonSet}`
      : categoryLabel(selectedCategory)
    : '';
  if (selectedCategory) {
    document.getElementById('activeCategoryBadge').textContent = selectedPath;
  }
  if (!document.getElementById('quizBox').classList.contains('hidden') && !answered) {
    const mission = activeQuests[currentQuestIndex];
    if (mission) {
      document.getElementById('questionText').textContent = localize(mission.question);
      document.getElementById('activeCategoryBadge').textContent = selectedPath;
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
  if (!document.getElementById('studentSummary').classList.contains('hidden')) {
    updateStudentSummary();
  }
  renderQuestList();
  renderReports();
  renderUsers();
  renderCategoryOptions();
  renderCategories();
  renderLessonSets();
  refreshPendingSyncStatus();
  updateStartButton();
}

async function updateNetworkStatus() {
  const badge = document.getElementById('statusBadge');
  let available = false;
  if (navigator.onLine) {
    try {
      // Browser network status alone does not prove the classroom server is reachable.
      const response = await fetch('/api/health', { cache: 'no-store' });
      available = response.ok;
    } catch (error) {
      available = false;
    }
  }
  badge.textContent = available ? t('online') : t('offline');
  badge.className = `badge ${available ? 'online' : 'offline'}`;
}
