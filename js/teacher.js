function createTask() {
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
  if (editingIndex === null) quests.push(mission);
  else quests[editingIndex] = mission;
  persist('quest_tasks', quests);
  editingIndex = null;
  clearTaskForm();
  renderQuestList();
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
  quests.forEach((mission, index) => {
    const item = document.createElement('li');
    const title = document.createElement('strong');
    title.textContent = `${t(mission.category)} · ${localize(mission.question)}`;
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
}

function editQuest(index) {
  if (currentRole !== 'teacher') return;
  const mission = quests[index];
  document.getElementById('newTaskCategory').value = mission.category;
  document.getElementById('newTaskName').value = localize(mission.question);
  ['optA', 'optB', 'optC'].forEach((id, optionIndex) => {
    document.getElementById(id).value = localize(mission.options[optionIndex]);
  });
  document.getElementById('correctOpt').value = ['A', 'B', 'C'][mission.answerIndex];
  editingIndex = index;
  document.getElementById('saveTaskBtn').textContent = t('updateMission');
  document.getElementById('newTaskName').focus();
}

function deleteQuest(index) {
  if (currentRole !== 'teacher' || !window.confirm(t('confirmDeleteQuest'))) return;
  quests.splice(index, 1);
  persist('quest_tasks', quests);
  renderQuestList();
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
  const grouped = new Map();
  reports.forEach(report => {
    if (!grouped.has(report.student)) grouped.set(report.student, []);
    grouped.get(report.student).push(report);
  });
  grouped.forEach((records, studentName) => {
    const group = document.createElement('article');
    group.className = 'student-report-group';
    const heading = document.createElement('div');
    heading.className = 'student-report-header';
    const name = document.createElement('h3');
    name.textContent = `👤 ${studentName}`;
    const totalCorrect = records.filter(record => record.status === 'correct' || (record.status || '').includes('Betul')).length;
    const totalStars = records.reduce((sum, record) => sum + Number(record.score || 0), 0);
    const summary = document.createElement('span');
    summary.className = 'student-summary-badge';
    summary.textContent = `${t('correctCount')}: ${totalCorrect}/${records.length} · ${t('starsTotal')}: ${totalStars} ⭐`;
    heading.append(name, summary);
    const table = document.createElement('table');
    table.className = 'report-table';
    const body = document.createElement('tbody');
    records.slice(0, 50).forEach(record => {
      const row = document.createElement('tr');
      const date = new Date(record.time);
      const time = document.createElement('td');
      time.textContent = Number.isNaN(date.getTime()) ? record.time : date.toLocaleString(language === 'ms' ? 'ms-MY' : 'en-US');
      const task = document.createElement('td');
      task.textContent = record.task;
      const status = document.createElement('td');
      status.textContent = record.status === 'correct' || (record.status || '').includes('Betul') ? t('reportStatusCorrect') : t('reportStatusTry');
      const score = document.createElement('td');
      score.textContent = `${Number(record.score || 0)} ⭐`;
      row.append(time, task, status, score);
      body.appendChild(row);
    });
    table.appendChild(body);
    group.append(heading, table);
    container.appendChild(group);
  });
}

function exportReportPDF() {
  if (currentRole === 'teacher') window.print();
}
