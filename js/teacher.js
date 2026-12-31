// Teachers manage mission content without changing gameplay code.
async function createTask() {
  if (currentRole !== 'teacher') return;
  const category = document.getElementById('newTaskCategory').value;
  const question = document.getElementById('newTaskName').value.trim();
  const options = ['optA', 'optB', 'optC'].map(id => document.getElementById(id).value.trim());
  const answerIndex = ['A', 'B', 'C'].indexOf(document.getElementById('correctOpt').value);
  if (!question || options.some(option => !option)) {
    window.alert(t('invalidForm'));
    return;
  }
  const mission = { category, question, options, answerIndex };
  try {
    // Reuse the database ID when editing.
    const path = editingIndex === null ? '/api/missions' : `/api/missions/${editingIndex}`;
    const result = await apiRequest(path, {
      method: editingIndex === null ? 'POST' : 'PUT',
      body: mission
    });
    if (editingIndex === null) quests.push(result.mission);
    else quests = quests.map(saved => saved.id === result.mission.id ? result.mission : saved);
    editingIndex = null;
    clearTaskForm();
    renderQuestList();
  } catch (error) {
    window.alert(error.message);
  }
}

async function addCategory(event) {
  if (event) event.preventDefault();
  if (currentRole !== 'teacher') return;
  const input = document.getElementById('newCategoryName');
  const errorMessage = document.getElementById('categoryDialogError');
  const name = input.value.trim();
  if (!name) {
    errorMessage.textContent = t('categoryRequired');
    input.focus();
    return;
  }

  try {
    const result = await apiRequest('/api/categories', {
      method: 'POST',
      body: { name }
    });
    categories.push(result.category);
    input.value = '';
    renderCategoryOptions(result.category.name);
    renderQuestList();
    errorMessage.textContent = '';
    closeCategoryDialog();
  } catch (error) {
    errorMessage.textContent = error.status === 409 ? t('duplicateCategory') : error.message;
  }
}

function handleCategorySelection() {
  const select = document.getElementById('newTaskCategory');
  if (select.value) {
    select.dataset.currentCategory = select.value;
    return;
  }

  const previousSelection = select.dataset.currentCategory;
  renderCategoryOptions(previousSelection);
  const dialog = document.getElementById('categoryDialog');
  document.getElementById('categoryDialogError').textContent = '';
  document.getElementById('newCategoryName').value = '';
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
  document.getElementById('newCategoryName').focus();
}

function closeCategoryDialog() {
  const dialog = document.getElementById('categoryDialog');
  if (typeof dialog.close === 'function' && dialog.open) dialog.close();
  else dialog.removeAttribute('open');
  document.getElementById('newTaskCategory').focus();
}

// Refresh options after category or language changes.
function renderCategoryOptions(selectedName) {
  const select = document.getElementById('newTaskCategory');
  if (!select) return;
  const previousSelection = selectedName || select.value || select.dataset.currentCategory;
  select.replaceChildren();
  categories.forEach(category => {
    const option = document.createElement('option');
    option.value = category.name;
    option.textContent = categoryLabel(category.name);
    select.appendChild(option);
  });
  // An empty value opens the category dialog.
  const addOption = document.createElement('option');
  addOption.value = '';
  addOption.textContent = t('addCategoryOption');
  select.appendChild(addOption);
  const fallbackSelection = categories.length ? categories[0].name : '';
  select.value = categories.some(category => category.name === previousSelection)
    ? previousSelection
    : fallbackSelection;
  select.dataset.currentCategory = select.value;
}

function clearTaskForm() {
  ['newTaskName', 'optA', 'optB', 'optC'].forEach(id => { document.getElementById(id).value = ''; });
  document.getElementById('saveTaskBtn').textContent = t('saveMission');
}

function renderQuestList() {
  const list = document.getElementById('questManageList');
  if (!list) return;
  list.replaceChildren();
  if (!quests.length) {
    const empty = document.createElement('li');
    empty.textContent = t('noMissions');
    list.appendChild(empty);
    return;
  }
  // Group missions in server category order.
  const groupedMissions = new Map();
  quests.forEach(mission => {
    if (!groupedMissions.has(mission.category)) groupedMissions.set(mission.category, []);
    groupedMissions.get(mission.category).push(mission);
  });
  const categoryOrder = categories.map(category => category.name);
  groupedMissions.forEach((missions, category) => {
    if (!categoryOrder.includes(category)) categoryOrder.push(category);
  });

  categoryOrder.forEach(category => {
    const missions = groupedMissions.get(category);
    if (!missions || !missions.length) return;
    const heading = document.createElement('li');
    heading.className = 'mission-category-heading';
    heading.textContent = `${categoryLabel(category)} (${missions.length})`;
    list.appendChild(heading);

    missions.forEach(mission => {
      const index = quests.indexOf(mission);
      const item = document.createElement('li');
      const title = document.createElement('strong');
      title.textContent = localize(mission.question);
      const actions = document.createElement('div');
      actions.className = 'list-actions';
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'btn-small neutral';
      edit.textContent = t('edit');
      edit.addEventListener('click', () => editQuest(index));
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'btn-small danger';
      remove.textContent = t('delete');
      remove.addEventListener('click', () => deleteQuest(index));
      actions.append(edit, remove);
      item.append(title, actions);
      list.appendChild(item);
    });
  });
}

function editQuest(index) {
  if (currentRole !== 'teacher') return;
  const mission = quests[index];
  document.getElementById('newTaskCategory').value = mission.category;
  document.getElementById('newTaskCategory').dataset.currentCategory = mission.category;
  document.getElementById('newTaskName').value = localize(mission.question);
  ['optA', 'optB', 'optC'].forEach((id, optionIndex) => {
    document.getElementById(id).value = localize(mission.options[optionIndex]);
  });
  document.getElementById('correctOpt').value = ['A', 'B', 'C'][mission.answerIndex];
  editingIndex = mission.id;
  document.getElementById('saveTaskBtn').textContent = t('updateMission');
  document.getElementById('newTaskName').focus();
}

async function deleteQuest(index) {
  if (currentRole !== 'teacher' || !window.confirm(t('confirmDeleteQuest'))) return;
  const mission = quests[index];
  try {
    await apiRequest(`/api/missions/${mission.id}`, { method: 'DELETE' });
    quests = quests.filter(saved => saved.id !== mission.id);
    renderQuestList();
  } catch (error) {
    window.alert(error.message);
  }
}

function renderReports() {
  const container = document.getElementById('reportList');
  if (!container) return;
  container.replaceChildren();
  if (!reports.length) {
    const empty = document.createElement('p');
    empty.className = 'empty-note';
    empty.textContent = t('noReports');
    container.appendChild(empty);
    return;
  }
  // Render one report card per student.
  reports.forEach(student => {
    const group = document.createElement('article');
    group.className = 'student-report-group';
    const heading = document.createElement('div');
    heading.className = 'student-report-header';
    const name = document.createElement('h3');
    name.textContent = `👤 ${student.username}`;
    const summary = document.createElement('span');
    summary.className = 'student-summary-badge';
    summary.textContent = `${t('accuracyLabel')}: ${student.accuracy}% · ${t('correctCount')}: ${student.correctCount}/${student.attemptsCount}`;
    heading.append(name, summary);

    const points = document.createElement('p');
    points.className = 'student-report-points';
    points.textContent = `${t('starsTotal')}: ${student.points} ⭐ · ${t('earnedPoints')}: ${student.earnedPoints} ⭐`;

    const lastActive = student.lastActive ? new Date(student.lastActive) : null;
    const lastActiveText = document.createElement('p');
    lastActiveText.className = 'student-report-last-active';
    if (lastActive && !Number.isNaN(lastActive.getTime())) {
      lastActiveText.textContent = `${t('lastActiveLabel')}: ${lastActive.toLocaleString(language === 'ms' ? 'ms-MY' : 'en-US')}`;
    }

    const categorySummary = document.createElement('p');
    categorySummary.className = 'student-report-categories';
    // Summary totals include all attempts; details show recent attempts.
    categorySummary.textContent = student.categories.length
      ? student.categories.map(category => `${categoryLabel(category.category)}: ${category.correct}/${category.attempts}`).join(' · ')
      : t('noStudentAttempts');

    const details = document.createElement('details');
    details.className = 'student-attempt-details';
    const summaryLabel = document.createElement('summary');
    summaryLabel.textContent = `${t('viewAttempts')} (${student.attemptsCount})`;
    details.appendChild(summaryLabel);

    const table = document.createElement('table');
    table.className = 'report-table';
    const tableHead = document.createElement('thead');
    const headerRow = document.createElement('tr');
    [t('timeColumn'), t('categoryColumn'), t('questionLabel'), t('statusColumn'), t('stars')].forEach(label => {
      const cell = document.createElement('th');
      cell.textContent = label;
      headerRow.appendChild(cell);
    });
    tableHead.appendChild(headerRow);
    table.appendChild(tableHead);
    const body = document.createElement('tbody');
    student.attempts.forEach(record => {
      const row = document.createElement('tr');
      const date = new Date(record.time);
      const time = document.createElement('td');
      time.textContent = Number.isNaN(date.getTime()) ? record.time : date.toLocaleString(language === 'ms' ? 'ms-MY' : 'en-US');
      const category = document.createElement('td');
      category.textContent = categoryLabel(record.category);
      const task = document.createElement('td');
      task.textContent = record.task;
      const status = document.createElement('td');
      status.textContent = record.status === 'correct' ? t('reportStatusCorrect') : t('reportStatusTry');
      const score = document.createElement('td');
      score.textContent = `${Number(record.score || 0)} ⭐`;
      row.append(time, category, task, status, score);
      body.appendChild(row);
    });
    table.appendChild(body);
    details.appendChild(table);
    group.append(heading, points);
    if (lastActiveText.textContent) group.appendChild(lastActiveText);
    group.append(categorySummary, details);
    container.appendChild(group);
  });
}

function exportReportPDF() {
  // Print only the teacher report.
  if (currentRole === 'teacher') window.print();
}
