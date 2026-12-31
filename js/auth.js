// Ask the server to authenticate the user, then load records for the returned role.
async function login(event) {
  if (event) event.preventDefault();
  const username = document.getElementById('loginUser').value.trim();
  const password = document.getElementById('loginPass').value;
  const error = document.getElementById('loginError');
  error.textContent = '';

  try {
    const result = await apiRequest('/api/login', {
      method: 'POST',
      body: { username, password }
    });
    await enterSession(result.user);
  } catch (requestError) {
    error.textContent = requestError.status === 401 ? t('loginError') : requestError.message;
  }
}

// Restore the session cookie; 401 means sign-in is needed.
async function restoreSession() {
  try {
    const result = await apiRequest('/api/me');
    await enterSession(result.user);
  } catch (requestError) {
    if (requestError.status !== 401) {
      document.getElementById('loginError').textContent = requestError.message;
    }
  }
}

async function enterSession(user) {
  // Load role data before opening its dashboard.
  let sessionData = {};
  if (user.role === 'student') {
    const [missionResult, categoryResult] = await Promise.all([
      apiRequest('/api/missions'),
      apiRequest('/api/categories')
    ]);
    sessionData.missions = missionResult.missions;
    sessionData.categories = categoryResult.categories;
  } else if (user.role === 'teacher') {
    const [missionResult, reportResult, categoryResult] = await Promise.all([
      apiRequest('/api/missions'),
      apiRequest('/api/reports'),
      apiRequest('/api/categories')
    ]);
    sessionData.missions = missionResult.missions;
    sessionData.reports = reportResult.students;
    sessionData.categories = categoryResult.categories;
  } else {
    sessionData.users = (await apiRequest('/api/users')).users;
  }
  currentUserId = user.id;
  currentUser = user.username;
  currentRole = user.role;
  if (sessionData.missions) quests = sessionData.missions;
  if (sessionData.reports) reports = sessionData.reports;
  if (sessionData.categories) categories = sessionData.categories;
  if (sessionData.users) users = sessionData.users;
  hideViews();
  document.getElementById('currentUserBadge').classList.remove('hidden');
  document.getElementById('headerLogoutButton').classList.remove('hidden');
  if (currentRole === 'student') {
    points = user.points;
    document.getElementById('studentPoints').textContent = points;
    document.getElementById('studentView').classList.remove('hidden');
    backToCategories();
  } else if (currentRole === 'teacher') {
    document.getElementById('teacherView').classList.remove('hidden');
    renderQuestList();
    renderReports();
  } else {
    document.getElementById('adminView').classList.remove('hidden');
    renderUsers();
  }
  applyLanguage();
  if (currentRole === 'student') syncPendingAttempts();
}

function hideViews() {
  ['loginView', 'studentView', 'teacherView', 'adminView'].forEach(id => {
    document.getElementById(id).classList.add('hidden');
  });
}

// End the server session as well as the local view state.
async function logout() {
  clearInterval(gentleTimerInterval);
  gentleTimerInterval = null;
  gentleTimerPaused = false;
  let requestError = null;
  try {
    await apiRequest('/api/logout', { method: 'POST' });
  } catch (error) {
    requestError = error;
  }

  hideViews();
  document.getElementById('loginView').classList.remove('hidden');
  document.getElementById('currentUserBadge').classList.add('hidden');
  document.getElementById('headerLogoutButton').classList.add('hidden');
  document.getElementById('loginUser').value = '';
  document.getElementById('loginPass').value = '';
  currentRole = null;
  currentUser = null;
  currentUserId = null;
  selectedCategory = null;
  selectedLessonSet = null;
  setPendingSyncStatus(0);
  document.getElementById('breakPanel').classList.add('hidden');
  document.getElementById('loginUser').focus();
  if (requestError) window.alert(requestError.message);
}
