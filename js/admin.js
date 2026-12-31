function renderUsers() {
  const list = document.getElementById('userList');
  if (!list) return;
  list.replaceChildren();
  users.forEach((user, index) => {
    const item = document.createElement('li');
    const summary = document.createElement('strong');
    summary.textContent = `${user.username} · ${t(`role${user.role[0].toUpperCase()}${user.role.slice(1)}`)}`;
    const actions = document.createElement('div');
    actions.className = 'list-actions';
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'btn-small neutral';
    edit.textContent = t('edit');
    edit.addEventListener('click', () => editUser(index));
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'btn-small danger';
    remove.textContent = t('delete');
    remove.addEventListener('click', () => deleteUser(index));
    actions.append(edit, remove);
    item.append(summary, actions);
    list.appendChild(item);
  });
}

function addUser() {
  if (currentRole !== 'admin') return;
  const username = document.getElementById('newUsername').value.trim();
  const password = document.getElementById('newPassword').value;
  const role = document.getElementById('newRole').value;
  if (!username || !password) {
    window.alert(t('invalidAccount'));
    return;
  }
  const duplicate = users.some((user, index) => user.username.toLowerCase() === username.toLowerCase() && index !== editingUserIndex);
  if (duplicate) {
    window.alert(t('duplicateUser'));
    return;
  }
  if (editingUserIndex === null) users.push({ username, password, role });
  else {
    const oldUsername = users[editingUserIndex].username;
    if (oldUsername === currentUser && role !== currentRole) {
      window.alert(t('cannotChangeOwnRole'));
      return;
    }
    users[editingUserIndex] = { username, password, role };
    if (oldUsername !== username) {
      const oldKey = getUserPointsKey(oldUsername);
      const pointsValue = localStorage.getItem(oldKey);
      if (pointsValue !== null) {
        localStorage.setItem(getUserPointsKey(username), pointsValue);
        localStorage.removeItem(oldKey);
      }
      if (currentUser === oldUsername) currentUser = username;
    }
  }
  persist('quest_users', users);
  editingUserIndex = null;
  document.getElementById('newUsername').value = '';
  document.getElementById('newPassword').value = '';
  document.getElementById('newRole').value = 'student';
  document.getElementById('userFormTitle').textContent = t('addAccount');
  document.getElementById('saveUserBtn').textContent = t('addAccountButton');
  renderUsers();
  applyLanguage();
  window.alert(t('userSaved'));
}

function editUser(index) {
  if (currentRole !== 'admin') return;
  const user = users[index];
  document.getElementById('newUsername').value = user.username;
  document.getElementById('newPassword').value = user.password;
  document.getElementById('newRole').value = user.role;
  editingUserIndex = index;
  document.getElementById('userFormTitle').textContent = `${t('edit')} · ${user.username}`;
  document.getElementById('saveUserBtn').textContent = t('updateAccountButton');
  document.getElementById('newUsername').focus();
}

function deleteUser(index) {
  if (currentRole !== 'admin') return;
  const user = users[index];
  if (users.length <= 1) return window.alert(t('lastAccount'));
  if (user.username === currentUser) return window.alert(t('cannotDeleteSelf'));
  if (!window.confirm(t('confirmDeleteUser'))) return;
  users.splice(index, 1);
  persist('quest_users', users);
  renderUsers();
}
