document.getElementById('loginForm').addEventListener('submit', login);
document.getElementById('languageSelect').addEventListener('change', event => {
  language = event.target.value;
  localStorage.setItem('quest_language', language);
  applyLanguage();
});
document.querySelectorAll('[data-category]').forEach(button => {
  button.addEventListener('click', () => selectCategory(button.dataset.category));
});
document.getElementById('startQuizBtn').addEventListener('click', nextQuestion);
window.addEventListener('online', updateNetworkStatus);
window.addEventListener('offline', updateNetworkStatus);
applyLanguage();
