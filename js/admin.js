// Account permissions are checked by the server before these management routes run.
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

async function addUser() {
  if (currentRole !== 'admin') return;
  const username = document.getElementById('newUsername').value.trim();
  const password = document.getElementById('newPassword').value;
  const role = document.getElementById('newRole').value;
  if (!username || (editingUserId === null && !password)) {
    window.alert(t('invalidAccount'));
    return;
  }
  try {
    // An omitted password on an edit means keep the existing server-side password hash.
    const body = { username, role };
    if (password) body.password = password;
    const path = editingUserId === null ? '/api/users' : `/api/users/${editingUserId}`;
    const isNewUser = editingUserId === null;
    const result = await apiRequest(path, {
      method: isNewUser ? 'POST' : 'PUT',
      body
    });
    if (result.user.id === currentUserId) currentUser = result.user.username;
    if (isNewUser) users.push(result.user);
    else users = users.map(account => account.id === result.user.id ? result.user : account);
    users.sort((left, right) => left.username.localeCompare(right.username));
    editingUserId = null;
    document.getElementById('newUsername').value = '';
    document.getElementById('newPassword').value = '';
    document.getElementById('newRole').value = 'student';
    document.getElementById('userFormTitle').textContent = t('addAccount');
    document.getElementById('saveUserBtn').textContent = t('addAccountButton');
    renderUsers();
    applyLanguage();
    window.alert(t('userSaved'));
  } catch (error) {
    window.alert(error.message);
  }
}

function editUser(index) {
  if (currentRole !== 'admin') return;
  const user = users[index];
  document.getElementById('newUsername').value = user.username;
  document.getElementById('newPassword').value = '';
  document.getElementById('newRole').value = user.role;
  // Use database IDs because row order can change.
  editingUserId = user.id;
  document.getElementById('userFormTitle').textContent = `${t('edit')} · ${user.username}`;
  document.getElementById('saveUserBtn').textContent = t('updateAccountButton');
  document.getElementById('newUsername').focus();
}

async function deleteUser(index) {
  if (currentRole !== 'admin') return;
  const user = users[index];
  if (user.username === currentUser) return window.alert(t('cannotDeleteSelf'));
  if (!window.confirm(t('confirmDeleteUser'))) return;
  try {
    await apiRequest(`/api/users/${user.id}`, { method: 'DELETE' });
    users = users.filter(account => account.id !== user.id);
    renderUsers();
  } catch (error) {
    window.alert(error.message);
  }
}
