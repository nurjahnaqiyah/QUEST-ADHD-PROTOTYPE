// Teachers manage mission content without changing gameplay code.
const ADD_LESSON_SET_OPTION = '__add_lesson_set__';

async function createTask() {
  if (currentRole !== 'teacher') return;
  const category = document.getElementById('newTaskCategory').value;
  const lessonSet = document.getElementById('newTaskLessonSet').value;
  const question = document.getElementById('newTaskName').value.trim();
  const options = ['optA', 'optB', 'optC'].map(id => document.getElementById(id).value.trim());
  const answerIndex = ['A', 'B', 'C'].indexOf(document.getElementById('correctOpt').value);
  if (!lessonSet || !question || options.some(option => !option)) {
    window.alert(t('invalidForm'));
    return;
  }
  const mission = { category, lessonSet, question, options, answerIndex };
  const editedMissionId = editingIndex;
  try {
    const path = editingIndex === null ? '/api/missions' : `/api/missions/${editingIndex}`;
    const result = await apiRequest(path, {
      method: editingIndex === null ? 'POST' : 'PUT',
      body: mission
    });
    if (editingIndex === null) quests.push(result.mission);
    else quests = quests.map(saved => saved.id === editedMissionId ? result.mission : saved);
    editingIndex = null;
    renderLessonSetOptions(category, result.mission.lessonSet);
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
    renderLessonSetOptions(result.category.name);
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
    const categoryChanged = select.dataset.currentCategory !== select.value;
    select.dataset.currentCategory = select.value;
    renderLessonSetOptions(select.value, categoryChanged ? '' : undefined);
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

function handleLessonSetSelection() {
  const select = document.getElementById('newTaskLessonSet');
  if (select.value !== ADD_LESSON_SET_OPTION) {
    select.dataset.currentLessonSet = select.value;
    return;
  }

  const previousSelection = select.dataset.currentLessonSet || '';
  renderLessonSetOptions(document.getElementById('newTaskCategory').value, previousSelection);
  document.getElementById('lessonSetDialogError').textContent = '';
  document.getElementById('newLessonSetName').value = '';
  const dialog = document.getElementById('lessonSetDialog');
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
  document.getElementById('newLessonSetName').focus();
}

function addLessonSet(event) {
  if (event) event.preventDefault();
  if (currentRole !== 'teacher') return;
  const input = document.getElementById('newLessonSetName');
  const errorMessage = document.getElementById('lessonSetDialogError');
  const name = input.value.trim();
  if (!name || name.length > 40) {
    errorMessage.textContent = t('lessonSetNameRequired');
    input.focus();
    return;
  }

  const category = document.getElementById('newTaskCategory').value;
  const existing = quests.find(mission =>
    mission.category === category &&
    (mission.lessonSet || 'Lesson 1').toLocaleLowerCase() === name.toLocaleLowerCase()
  );
  renderLessonSetOptions(category, existing ? existing.lessonSet : name);
  errorMessage.textContent = '';
  closeLessonSetDialog();
}

function closeLessonSetDialog() {
  const dialog = document.getElementById('lessonSetDialog');
  if (typeof dialog.close === 'function' && dialog.open) dialog.close();
  else dialog.removeAttribute('open');
  document.getElementById('newTaskLessonSet').focus();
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
  renderLessonSetOptions(select.value);
}

function renderLessonSetOptions(category, selectedName) {
  const select = document.getElementById('newTaskLessonSet');
  if (!select) return;
  const categoryChanged = select.dataset.category !== category;
  const previousSelection = selectedName !== undefined
    ? selectedName
    : categoryChanged
      ? ''
      : select.value || select.dataset.currentLessonSet || '';
  const setNames = [...new Set(quests
    .filter(mission => mission.category === category)
    .map(mission => mission.lessonSet || 'Lesson 1'))];
  select.replaceChildren();

  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = t('chooseLessonSet');
  placeholder.disabled = true;
  select.appendChild(placeholder);

  setNames.forEach(name => {
    const option = document.createElement('option');
    option.value = name;
    option.textContent = name;
    select.appendChild(option);
  });

  if (previousSelection && !setNames.some(name => name.toLocaleLowerCase() === previousSelection.toLocaleLowerCase())) {
    const newSet = document.createElement('option');
    newSet.value = previousSelection;
    newSet.textContent = previousSelection;
    select.appendChild(newSet);
  }

  const addOption = document.createElement('option');
  addOption.value = ADD_LESSON_SET_OPTION;
  addOption.textContent = t('addLessonSetOption');
  select.appendChild(addOption);

  const matchedName = setNames.find(name => name.toLocaleLowerCase() === previousSelection.toLocaleLowerCase());
  select.value = matchedName || (previousSelection && previousSelection !== ADD_LESSON_SET_OPTION ? previousSelection : '');
  select.dataset.category = category;
  select.dataset.currentLessonSet = select.value;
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
    if (!groupedMissions.has(mission.category)) groupedMissions.set(mission.category, new Map());
    const lessonSets = groupedMissions.get(mission.category);
    const lessonSet = mission.lessonSet || 'Lesson 1';
    if (!lessonSets.has(lessonSet)) lessonSets.set(lessonSet, []);
    lessonSets.get(lessonSet).push(mission);
  });
  const categoryOrder = categories.map(category => category.name);
  groupedMissions.forEach((lessonSets, category) => {
    if (!categoryOrder.includes(category)) categoryOrder.push(category);
  });

  categoryOrder.forEach(category => {
    const lessonSets = groupedMissions.get(category);
    if (!lessonSets || !lessonSets.size) return;
    const missionCount = [...lessonSets.values()].reduce((total, missions) => total + missions.length, 0);
    const heading = document.createElement('li');
    heading.className = 'mission-category-heading';
    heading.textContent = `${categoryLabel(category)} (${missionCount})`;
    list.appendChild(heading);

    lessonSets.forEach((missions, lessonSet) => {
      const setHeading = document.createElement('li');
      setHeading.className = 'mission-set-heading';
      setHeading.textContent = `${lessonSet} (${missions.length})`;
      list.appendChild(setHeading);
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
  });
}

function editQuest(index) {
  if (currentRole !== 'teacher') return;
  const mission = quests[index];
  document.getElementById('newTaskCategory').value = mission.category;
  document.getElementById('newTaskCategory').dataset.currentCategory = mission.category;
  renderLessonSetOptions(mission.category, mission.lessonSet || 'Lesson 1');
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
    summary.textContent = `${t('accuracyLabel')}: ${student.accuracy}% · ${t('correctCount')}: ${student.correctQuestions} · ${t('incorrectCount')}: ${student.incorrectQuestions}`;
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

    const details = document.createElement('details');
    details.className = 'student-attempt-details';
    const summaryLabel = document.createElement('summary');
    summaryLabel.textContent = t('viewQuestionProgress');
    details.appendChild(summaryLabel);

    const table = document.createElement('table');
    table.className = 'report-table';
    const tableHead = document.createElement('thead');
    const headerRow = document.createElement('tr');
    [t('categoryColumn'), t('lessonSetColumn'), t('correctCount'), t('incorrectCount')].forEach(label => {
      const cell = document.createElement('th');
      cell.textContent = label;
      headerRow.appendChild(cell);
    });
    tableHead.appendChild(headerRow);
    table.appendChild(tableHead);
    const body = document.createElement('tbody');
    student.questionProgress.forEach(progress => {
      const row = document.createElement('tr');
      const category = document.createElement('td');
      category.textContent = categoryLabel(progress.category);
      const lessonSet = document.createElement('td');
      lessonSet.textContent = progress.lessonSet;
      const correct = document.createElement('td');
      correct.textContent = progress.correct;
      const incorrect = document.createElement('td');
      incorrect.textContent = progress.incorrect;
      row.append(category, lessonSet, correct, incorrect);
      body.appendChild(row);
    });
    if (student.questionProgress.length) {
      table.appendChild(body);
      details.appendChild(table);
    } else {
      const empty = document.createElement('p');
      empty.className = 'empty-note';
      empty.textContent = t('noStudentAttempts');
      details.appendChild(empty);
    }
    group.append(heading, points);
    if (lastActiveText.textContent) group.appendChild(lastActiveText);
    group.appendChild(details);
    container.appendChild(group);
  });
}

function exportReportPDF() {
  // Print only the teacher report.
  if (currentRole === 'teacher') window.print();
}
