// Wire controls after modules load and restore the saved language.
document.getElementById('loginForm').addEventListener('submit', login);
document.getElementById('languageSelect').addEventListener('change', event => {
  language = event.target.value;
  // Only language is device-local; classroom data lives on the server.
  localStorage.setItem('quest_language', language);
  applyLanguage();
});
document.getElementById('categoryList').addEventListener('click', event => {
  const button = event.target.closest('[data-category]');
  if (button) selectCategory(button.dataset.category);
});
document.getElementById('lessonSetList').addEventListener('click', event => {
  const button = event.target.closest('[data-lesson-set]');
  if (button && !button.disabled) selectLessonSet(button.dataset.lessonSet);
});
document.getElementById('newTaskCategory').addEventListener('change', handleCategorySelection);
document.getElementById('newTaskLessonSet').addEventListener('change', handleLessonSetSelection);
document.getElementById('categoryForm').addEventListener('submit', addCategory);
document.getElementById('lessonSetForm').addEventListener('submit', addLessonSet);
document.getElementById('startQuizBtn').addEventListener('click', nextQuestion);
window.addEventListener('online', () => {
  updateNetworkStatus();
  syncPendingAttempts();
});
window.addEventListener('offline', updateNetworkStatus);
applyLanguage();
updateNetworkStatus();
restoreSession();
