// 1. DATA & LOCALSTORAGE
let defaultUsers = [
  { username: "student", password: "123", role: "student" },
  { username: "teacher", password: "123", role: "teacher" },
  { username: "admin", password: "123", role: "admin" }
];

let users = JSON.parse(localStorage.getItem('quest_users')) || defaultUsers;
let currentRole = null;
let currentUser = null;
let points = 0;
let reports = JSON.parse(localStorage.getItem('quest_reports') || '[]');
let timerInterval = null;
let timeLeft = 30;

// Senarai soalan mengikut kategori
let quests = [
  { category: "Matematik", question: "Berapakah 2 + 3 ?", options: ["4", "5", "6"], answer: "5", duration: 30 },
  { category: "Matematik", question: "Berapakah 7 - 2 ?", options: ["4", "5", "6"], answer: "5", duration: 30 },
  { category: "Bahasa Melayu", question: "Pilih huruf vokal:", options: ["B", "A", "K"], answer: "A", duration: 30 },
  { category: "Fokus & Logik", question: "Manakah warna lampu isyarat untuk BERHENTI?", options: ["Merah", "Hijau", "Biru"], answer: "Merah", duration: 30 }
];
let selectedCategory = null;
let activeQuests = [];
let currentQuestIndex = 0;
let editingIndex = null;
let editingUserIndex = null;

// Kiraan sesi untuk Summary
let sessionCorrect = 0;
let sessionWrong = 0;
let sessionScore = 0;

function getUserPointsKey() {
  return 'quest_points_' + (currentUser || 'guest');
}

// 2. AUDIO FEEDBACK (Web Audio API - Tanpa fail MP3 luar)
function playSound(type) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === 'correct') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, ctx.currentTime);
      osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.12);
      osc.frequency.setValueAtTime(783.99, ctx.currentTime + 0.24);
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      osc.start();
      osc.stop(ctx.currentTime + 0.4);
    } else if (type === 'wrong') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(280, ctx.currentTime);
      osc.frequency.setValueAtTime(220, ctx.currentTime + 0.15);
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      osc.start();
      osc.stop(ctx.currentTime + 0.35);
    } else if (type === 'timeout') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(440, ctx.currentTime);
      gain.gain.setValueAtTime(0.1, ctx.currentTime);
      osc.start();
      osc.stop(ctx.currentTime + 0.3);
  } else if (type === 'victory') {
      // Melodi happy bila selesai & berjaya
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, ctx.currentTime);       // C5
      osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.12); // E5
      osc.frequency.setValueAtTime(783.99, ctx.currentTime + 0.24); // G5
      osc.frequency.setValueAtTime(1046.5, ctx.currentTime + 0.36); // C6
      gain.gain.setValueAtTime(0.22, ctx.currentTime);
      osc.start();
      osc.stop(ctx.currentTime + 0.65);
    } else if (type === 'sad') {
      // Bunyi lembut bila belum berjaya
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(329.63, ctx.currentTime);       // E4
      osc.frequency.setValueAtTime(293.66, ctx.currentTime + 0.2);  // D4
      osc.frequency.setValueAtTime(261.63, ctx.currentTime + 0.4);  // C4
      gain.gain.setValueAtTime(0.18, ctx.currentTime);
      osc.start();
      osc.stop(ctx.currentTime + 0.65);
    }

    
  } catch (err) {
    console.log("Audio tidak dapat dimainkan:", err);
  }
}

// 3. STATUS ONLINE / OFFLINE
function updateNetworkStatus() {
  const badge = document.getElementById('statusBadge');
  if (navigator.onLine) {
    badge.textContent = "Online";
    badge.className = "badge online";
  } else {
    badge.textContent = "Offline (Saved Locally)";
    badge.className = "badge offline";
  }
}
window.addEventListener('online', updateNetworkStatus);
window.addEventListener('offline', updateNetworkStatus);
updateNetworkStatus();

// 4. LOGIN DENGAN VALID CREDENTIALS & RBAC
function login() {
  const uname = document.getElementById('loginUser').value.trim();
  const pass = document.getElementById('loginPass').value.trim();
  const errorEl = document.getElementById('loginError');

  const found = users.find(u => u.username === uname && u.password === pass);
  if (!found) {
    errorEl.textContent = "Username atau password salah!";
    return;
  }

  errorEl.textContent = "";
  currentUser = found.username;
  currentRole = found.role;

  const userBadge = document.getElementById('currentUserBadge');
  if (userBadge) {
    userBadge.textContent = `👤 ${currentUser} (${currentRole.toUpperCase()})`;
    userBadge.classList.remove('hidden');
  }

  document.getElementById('loginView').classList.add('hidden');
  document.getElementById('studentView').classList.add('hidden');
  document.getElementById('teacherView').classList.add('hidden');
  document.getElementById('adminView').classList.add('hidden');

  if (found.role === 'student') {
    document.getElementById('studentView').classList.remove('hidden');
    points = Number(localStorage.getItem(getUserPointsKey()) || 0);
    document.getElementById('studentPoints').textContent = points;
    backToCategories();
  } else if (found.role === 'teacher') {
    document.getElementById('teacherView').classList.remove('hidden');
    renderQuestList();
    renderReports();
  } else if (found.role === 'admin') {
    document.getElementById('adminView').classList.remove('hidden');
    renderUsers();
  }
}

function logout() {
  clearInterval(timerInterval);
  currentRole = null;
  currentUser = null;
  const userBadge = document.getElementById('currentUserBadge');
  if (userBadge) userBadge.classList.add('hidden');

  document.getElementById('loginUser').value = "";
  document.getElementById('loginPass').value = "";
  document.getElementById('studentView').classList.add('hidden');
  document.getElementById('teacherView').classList.add('hidden');
  document.getElementById('adminView').classList.add('hidden');
  document.getElementById('loginView').classList.remove('hidden');
}

// 5. MODUL PELAJAR: PILIH KATEGORI, KUIZ, TIMER & SUMMARY
function selectCategory(cat) {
  const startBtn = document.getElementById('startQuizBtn');
  startBtn.textContent = "Mula Misi";
  startBtn.classList.remove('hidden');

  selectedCategory = cat;
  activeQuests = quests.filter(q => q.category === cat);
  if (activeQuests.length === 0) {
    return alert(`Belum ada soalan dalam bahagian ${cat} lagi!`); } currentQuestIndex = 0; sessionCorrect = 0; sessionWrong = 0; sessionScore = 0;  document.getElementById('categoryView').classList.add('hidden'); document.getElementById('studentSummary').classList.add('hidden'); document.getElementById('quizBox').classList.remove('hidden'); document.getElementById('activeCategoryBadge').textContent = cat; document.getElementById('questionText').textContent = `Bahagian: ${cat} — Tekan Mula!`;
  document.getElementById('optionsBox').innerHTML = "";
  document.getElementById('startQuizBtn').classList.remove('hidden');
  const feedbackEl = document.getElementById('feedbackText');
  feedbackEl.textContent = "";
  feedbackEl.className = "feedback";
}

function backToCategories() {
  clearInterval(timerInterval);
  document.getElementById('quizBox').classList.add('hidden');
  document.getElementById('studentSummary').classList.add('hidden');
  document.getElementById('categoryView').classList.remove('hidden');
  const feedbackEl = document.getElementById('feedbackText');
  feedbackEl.textContent = "";
  feedbackEl.className = "feedback";
}

function startQuest() {
  if (activeQuests.length === 0) return backToCategories();
  const startTime = performance.now();
  const q = activeQuests[currentQuestIndex];
  timeLeft = q.duration;

  document.getElementById('startQuizBtn').classList.add('hidden');
  const feedbackEl = document.getElementById('feedbackText');
  feedbackEl.textContent = "";
  feedbackEl.className = "feedback";

  document.getElementById('questionText').textContent = q.question;
  document.getElementById('timerText').textContent = timeLeft;

  const optionsBox = document.getElementById('optionsBox');
  optionsBox.innerHTML = "";
  q.options.forEach(opt => {
    const btn = document.createElement('button');
    btn.className = "btn student";
    btn.textContent = opt;
    btn.onclick = () => checkAnswer(opt, q.answer, q.question);
    optionsBox.appendChild(btn);
  });

  clearInterval(timerInterval);
  timerInterval = setInterval(() => {
    timeLeft--;
    document.getElementById('timerText').textContent = timeLeft;
    if (timeLeft <= 0) {
      if (currentQuestIndex >= activeQuests.length) {
        setTimeout(showStudentSummary, 1000);
      } else {
        const startBtn = document.getElementById('startQuizBtn');
        startBtn.textContent = "Soalan Seterusnya →";
        startBtn.classList.remove('hidden');
      }

      clearInterval(timerInterval);
      playSound('timeout');
      sessionWrong++;
      currentQuestIndex++;
      saveProgress(`[${q.category}]${q.question}`, "Tidak Selesai (Masa Tamat)", 0);
      feedbackEl.textContent = "⏰ Masa tamat! Cuba lagi ya.";
      feedbackEl.className = "feedback feedback-timeout";
      document.getElementById('optionsBox').innerHTML = "";
      if (currentQuestIndex >= activeQuests.length) {
        setTimeout(showStudentSummary, 1000);
      } else {
        document.getElementById('startQuizBtn').classList.remove('hidden');
      }
    }
  }, 1000);

  console.log("Masa buka soalan:", (performance.now() - startTime).toFixed(2), "ms");
}

function checkAnswer(selected, correct, questionTitle) {
  clearInterval(timerInterval);
  const feedback = document.getElementById('feedbackText');
    if (currentQuestIndex >= activeQuests.length) {
    setTimeout(showStudentSummary, 1000);
  } else {
    const startBtn = document.getElementById('startQuizBtn');
    startBtn.textContent = "Soalan Seterusnya →";
    startBtn.classList.remove('hidden');
  }


  if (selected === correct) {
    playSound('correct');
    points += 10;
    sessionScore += 10;
    sessionCorrect++;
    localStorage.setItem(getUserPointsKey(), points);
    document.getElementById('studentPoints').textContent = points;
    feedback.textContent = "🎉 Tahniah! Jawapan betul (+10 mata)";
    feedback.className = "feedback feedback-correct";
    saveProgress(`[${selectedCategory}]${questionTitle}`, "Selesai (Betul)", 10);
  } else {
    playSound('wrong');
    sessionWrong++;
    feedback.textContent = "😊 Hampir tepat! Cuba lagi misi seterusnya.";
    feedback.className = "feedback feedback-wrong";
    saveProgress(`[${selectedCategory}]${questionTitle}`, "Selesai (Salah)", 0);
  }

  currentQuestIndex++;
  document.getElementById('optionsBox').innerHTML = "";

  if (currentQuestIndex >= activeQuests.length) {
    setTimeout(showStudentSummary, 1000);
  } else {
    document.getElementById('startQuizBtn').classList.remove('hidden');
  }
}

function launchConfetti() {
  const colors = ['#facc15', '#22c55e', '#3b82f6', '#ec4899', '#f97316', '#8b5cf6'];
  for (let i = 0; i < 65; i++) {
    const piece = document.createElement('div');
    piece.className = 'confetti-piece';
    piece.style.left = Math.random() * 100 + 'vw';
    piece.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];
    piece.style.animationDuration = (2 + Math.random() * 2) + 's';
    piece.style.animationDelay = (Math.random() * 0.4) + 's';
    document.body.appendChild(piece);
    setTimeout(() => piece.remove(), 4500);
  }
}

function showStudentSummary() {
  const total = activeQuests.length;
  const percent = total > 0 ? Math.round((sessionCorrect / total) * 100) : 0;

  document.getElementById('quizBox').classList.add('hidden');
  const feedbackEl = document.getElementById('feedbackText');
  feedbackEl.textContent = "";
  feedbackEl.className = "feedback";

  const summaryCard = document.getElementById('studentSummary');
  summaryCard.classList.remove('hidden', 'summary-card-sad');

  document.getElementById('sumTotal').textContent = total;
  document.getElementById('sumCorrect').textContent = sessionCorrect;
  document.getElementById('sumWrong').textContent = sessionWrong;
  document.getElementById('sumScore').textContent = "⭐ +" + sessionScore;

  const bar = document.getElementById('progressBar');
  bar.style.width = percent + "%";
  bar.textContent = percent + "%";

  const iconEl = document.getElementById('summaryIcon');
  const headingEl = document.getElementById('summaryHeading');
  const msgEl = document.getElementById('sumMessage');

  if (percent >= 50) {
    // BERJAYA: Confetti + Sound Happy + Animasi Ceria
    iconEl.textContent = percent === 100 ? "🏆" : "🎉";
    iconEl.className = "trophy-badge anim-happy";
    headingEl.textContent = percent === 100 ? "Tahniah! Cemerlang!" : "Tahniah! Bagus!";
    bar.style.background = percent === 100
      ? "linear-gradient(90deg, #22c55e, #16a34a)"
      : "linear-gradient(90deg, #3b82f6, #2563eb)";
    msgEl.textContent = percent === 100
      ? "🌟 Hebat sekali! Semua jawapan betul!"
      : "👍 Teruskan usaha, awak hampir sempurna!";
    playSound('victory');
    launchConfetti();
  } else {
    // BELUM BERJAYA: Animasi Sedih + Sound Lembut + Kata Semangat Ringkas
    summaryCard.classList.add('summary-card-sad');
    iconEl.textContent = "😢";
    iconEl.className = "trophy-badge anim-sad";
    headingEl.textContent = "Jom cuba lagi!";
    bar.style.background = "linear-gradient(90deg, #f59e0b, #d97706)";
    msgEl.textContent = "💪 Jangan putus asa! Awak pasti boleh buat lebih baik!";
    playSound('sad');
  }
}


function restartQuests() {
  if (selectedCategory) {
    selectCategory(selectedCategory);
  } else {
    backToCategories();
  }
}

// 6. SIMPAN LOKAL
function saveProgress(task, status, score) {
  const record = {
    student: currentUser || "student",
    task,
    status,
    score,
    mode: navigator.onLine ? "Online" : "Offline (Saved Locally)",
    time: new Date().toLocaleTimeString()
  };
  reports.unshift(record);
  localStorage.setItem('quest_reports', JSON.stringify(reports));
}

// 7. MODUL GURU
function createTask() {
  const category = document.getElementById('newTaskCategory').value;
  const name = document.getElementById('newTaskName').value.trim();
  const optA = document.getElementById('optA').value.trim();
  const optB = document.getElementById('optB').value.trim();
  const optC = document.getElementById('optC').value.trim();
  const correctKey = document.getElementById('correctOpt').value;
  const dur = Number(document.getElementById('newTaskTimer').value) || 30;

  if (!name || !optA || !optB || !optC) {
    return alert("Sila isi soalan dan ketiga-tiga pilihan jawapan (A, B, C)!");
  }

  const answerMap = { A: optA, B: optB, C: optC };
  const questData = {
    category,
    question: name,
    options: [optA, optB, optC],
    answer: answerMap[correctKey],
    duration: dur
  };

  if (editingIndex !== null) {
    quests[editingIndex] = questData;
    editingIndex = null;
    document.getElementById('saveTaskBtn').textContent = "Simpan & Hantar";
    alert("Misi berjaya dikemas kini!");
  } else {
    quests.push(questData);
    alert("Misi baharu berjaya ditambah untuk pelajar!");
  }

  document.getElementById('newTaskName').value = "";
  document.getElementById('optA').value = "";
  document.getElementById('optB').value = "";
  document.getElementById('optC').value = "";
  document.getElementById('newTaskTimer').value = 30;

  renderQuestList();
}

function renderQuestList() {
  const list = document.getElementById('questManageList');
  if (!list) return;
  list.innerHTML = "";

  quests.forEach((q, idx) => {
    const li = document.createElement('li');
    li.style.marginBottom = "10px";
    li.innerHTML = `
      <strong>[${q.category}]${q.question}</strong><br>
      <small>Pilihan: ${q.options.join(', ')} | <strong>Jawapan: ${q.answer}</strong> (${q.duration}s)</small><br>
      <button class="btn-small" style="background:#f59e0b; margin-top:4px;" onclick="editQuest(${idx})">Edit</button>
      <button class="btn-small" style="margin-top:4px;" onclick="deleteQuest(${idx})">Padam</button>
    `;
    list.appendChild(li);
  });
}

function editQuest(index) {
  const q = quests[index];
  document.getElementById('newTaskCategory').value = q.category || "Matematik";
  document.getElementById('newTaskName').value = q.question;
  document.getElementById('optA').value = q.options[0] || "";
  document.getElementById('optB').value = q.options[1] || "";
  document.getElementById('optC').value = q.options[2] || "";
  document.getElementById('newTaskTimer').value = q.duration;

  if (q.answer === q.options[0]) document.getElementById('correctOpt').value = "A";
  else if (q.answer === q.options[1]) document.getElementById('correctOpt').value = "B";
  else if (q.answer === q.options[2]) document.getElementById('correctOpt').value = "C";

  editingIndex = index;
  document.getElementById('saveTaskBtn').textContent = "Kemas Kini Misi";
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function deleteQuest(index) {
  if (quests.length <= 1) return alert("Sekurang-kurangnya 1 misi perlu ada!");
  quests.splice(index, 1);
  renderQuestList();
}

function renderReports() {
  const container = document.getElementById('reportList');
  container.innerHTML = "";

  if (reports.length === 0) {
    container.innerHTML = `<p style="text-align:center; color:#64748b;">Belum ada rekod pelajar lagi.</p>`;
    return;
  }

  const grouped = {};
  reports.forEach(r => {
    const name = r.student || "student";
    if (!grouped[name]) grouped[name] = [];
    grouped[name].push(r);
  });

  Object.keys(grouped).forEach(studentName => {
    const records = grouped[studentName];
    const totalScore = records.reduce((sum, r) => sum + Number(r.score || 0), 0);
    const totalCorrect = records.filter(r => r.status.includes("Betul")).length;

    const groupDiv = document.createElement('div');
    groupDiv.className = "student-report-group";

    let rowsHtml = "";
    records.forEach(r => {
      rowsHtml += `
        <tr>
          <td>${r.time}</td>
          <td>${r.task}</td>
          <td>${r.status}</td>
          <td>+${r.score}</td>
          <td>${r.mode}</td>
        </tr>
      `;
    });

    groupDiv.innerHTML = `
      <div class="student-report-header">
        <h4>👤 ${studentName}</h4>
        <span class="student-summary-badge">Betul: ${totalCorrect}/${records.length} Jumlah Mata: +${totalScore}</span>
      </div>
      <table class="report-table">
        <thead>
          <tr>
            <th>Masa</th>
            <th>Misi / Soalan</th>
            <th>Status</th>
            <th>Mata</th>
            <th>Mod</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    `;

    container.appendChild(groupDiv);
  });
}

function exportReportPDF() {
  window.print();
}

// 8. MODUL ADMIN
function renderUsers() {
  const list = document.getElementById('userList');
  list.innerHTML = "";
  users.forEach((u, idx) => {
    const li = document.createElement('li');
    li.style.marginBottom = "10px";
    li.innerHTML = `
      <strong>${u.username}</strong> (${u.role.toUpperCase()}) — Password: <code>${u.password}</code><br>
      <button class="btn-small" style="background:#f59e0b; margin-top:4px;" onclick="editUser(${idx})">Edit</button>
      <button class="btn-small" style="margin-top:4px;" onclick="deleteUser(${idx})">Padam</button>
    `;
    list.appendChild(li);
  });
}

function addUser() {
  const uname = document.getElementById('newUsername').value.trim();
  const pass = document.getElementById('newPassword').value.trim();
  const role = document.getElementById('newRole').value;

  if (!uname || !pass) return alert("Sila isi username dan password!");

  if (editingUserIndex !== null) {
    const duplicate = users.some(
      (u, i) => u.username.toLowerCase() === uname.toLowerCase() && i !== editingUserIndex
    );
    if (duplicate) return alert("Username sudah digunakan oleh akaun lain!");

    const oldUsername = users[editingUserIndex].username;
    users[editingUserIndex] = { username: uname, password: pass, role };

    if (oldUsername !== uname) {
      const oldKey = 'quest_points_' + oldUsername;
      const newKey = 'quest_points_' + uname;
      const savedPoints = localStorage.getItem(oldKey);
      if (savedPoints !== null) {
        localStorage.setItem(newKey, savedPoints);
        localStorage.removeItem(oldKey);
      }
      if (currentUser === oldUsername) {
        currentUser = uname;
      }
    }

    editingUserIndex = null;
    document.getElementById('saveUserBtn').textContent = "+ Tambah Akaun";
    document.getElementById('userFormTitle').textContent = "Tambah Akaun Pengguna Baharu";
    alert(`Akaun ${uname} berjaya dikemas kini!`);
  } else {
    if (users.some(u => u.username.toLowerCase() === uname.toLowerCase())) {
      return alert("Username sudah wujud!");
    }
    users.push({ username: uname, password: pass, role });
    alert(`Akaun ${uname} (${role}) berjaya ditambah!`);
  }

  localStorage.setItem('quest_users', JSON.stringify(users));
  document.getElementById('newUsername').value = "";
  document.getElementById('newPassword').value = "";
  document.getElementById('newRole').value = "student";
  renderUsers();
}

function editUser(index) {
  const u = users[index];
  document.getElementById('newUsername').value = u.username;
  document.getElementById('newPassword').value = u.password;
  document.getElementById('newRole').value = u.role;

  editingUserIndex = index;
  document.getElementById('saveUserBtn').textContent = "Kemas Kini Akaun";
  document.getElementById('userFormTitle').textContent = `Edit Akaun: ${u.username}`;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function deleteUser(index) {
  if (users.length <= 1) return alert("Sekurang-kurangnya 1 akaun perlu ada!");
  const u = users[index];
  if (u.username === currentUser) return alert("Anda tidak boleh memadam akaun yang sedang log masuk!");
  users.splice(index, 1);
  localStorage.setItem('quest_users', JSON.stringify(users));
  renderUsers();
}

// 9. TEKAN 'ENTER' UNTUK LOG MASUK
document.getElementById('loginUser').addEventListener('keydown', function (e) {
  if (e.key === 'Enter') {
    e.preventDefault();
    login();
  }
});

document.getElementById('loginPass').addEventListener('keydown', function (e) {
  if (e.key === 'Enter') {
    e.preventDefault();
    login();
  }
});
