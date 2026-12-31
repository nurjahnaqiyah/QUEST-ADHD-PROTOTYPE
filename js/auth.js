function login(event) {
  if (event) event.preventDefault();
  const username = document.getElementById('loginUser').value.trim();
  const password = document.getElementById('loginPass').value;
  const user = users.find(candidate => candidate.username.toLowerCase() === username.toLowerCase() && candidate.password === password);
  if (!user) {
    document.getElementById('loginError').textContent = t('loginError');
    return;
  }
  currentUser = user.username;
  currentRole = user.role;
  document.getElementById('loginError').textContent = '';
  document.getElementById('currentUserBadge').classList.remove('hidden');
  hideViews();
  if (currentRole === 'student') {
    points = Number(localStorage.getItem(getUserPointsKey(currentUser)) || 0);
    document.getElementById('studentPoints').textContent = points;
    document.getElementById('studentView').classList.remove('hidden');
    backToCategories();
  } else if (currentRole === 'teacher') {
    document.getElementById('teacherView').classList.remove('hidden');
  } else {
    document.getElementById('adminView').classList.remove('hidden');
  }
  applyLanguage();
}

function hideViews() {
  ['loginView', 'studentView', 'teacherView', 'adminView'].forEach(id => document.getElementById(id).classList.add('hidden'));
}

function logout() {
  clearInterval(gentleTimerInterval);
  gentleTimerInterval = null;
  gentleTimerPaused = false;
  hideViews();
  document.getElementById('loginView').classList.remove('hidden');
  document.getElementById('currentUserBadge').classList.add('hidden');
  document.getElementById('loginUser').value = '';
  document.getElementById('loginPass').value = '';
  currentRole = null;
  currentUser = null;
  selectedCategory = null;
  document.getElementById('breakPanel').classList.add('hidden');
  document.getElementById('loginUser').focus();
}
