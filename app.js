// DATA CONTOH (Database sementara di dalam memori/LocalStorage)
let currentRole = null;
let points = Number(localStorage.getItem('quest_points') || 0);
let reports = JSON.parse(localStorage.getItem('quest_reports') || '[]');
let timerInterval = null;
let timeLeft = 30;

// Senarai soalan (Modularity: tambah soalan di sini sahaja)
let quests = [
  { question: "Berapakah 2 + 3 ?", options: ["4", "5", "6"], answer: "5", duration: 30 },
  { question: "Pilih huruf vokal:", options: ["B", "A", "K"], answer: "A", duration: 30 }
];
let currentQuestIndex = 0;

// 1. STATUS ONLINE / OFFLINE (Reliability)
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

// 2. LOGIN & RBAC (Security)
function login(role) {
  currentRole = role;
  document.getElementById('loginView').classList.add('hidden');
  document.getElementById('studentView').classList.add('hidden');
  document.getElementById('teacherView').classList.add('hidden');
  document.getElementById('adminView').classList.add('hidden');

  if (role === 'student') {
    document.getElementById('studentView').classList.remove('hidden');
    document.getElementById('studentPoints').textContent = points;
  } else if (role === 'teacher') {
    document.getElementById('teacherView').classList.remove('hidden');
    renderReports();
  } else if (role === 'admin') {
    document.getElementById('adminView').classList.remove('hidden');
  }
}

function logout() {
  clearInterval(timerInterval);
  currentRole = null;
  document.getElementById('studentView').classList.add('hidden');
  document.getElementById('teacherView').classList.add('hidden');
  document.getElementById('adminView').classList.add('hidden');
  document.getElementById('loginView').classList.remove('hidden');
}

// 3. MODUL PELAJAR: MULA MISI & TIMER
function startQuest() {
  const startTime = performance.now(); // Bukti Performance
  const q = quests[currentQuestIndex % quests.length];
  timeLeft = q.duration;

  document.getElementById('startQuizBtn').classList.add('hidden');
  document.getElementById('feedbackText').textContent = "";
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
      clearInterval(timerInterval);
      saveProgress(q.question, "Tidak Selesai (Masa Tamat)", 0);
      document.getElementById('feedbackText').textContent = "⏰ Masa tamat! Cuba lagi ya.";
      document.getElementById('startQuizBtn').classList.remove('hidden');
      document.getElementById('optionsBox').innerHTML = "";
    }
  }, 1000);

  console.log("Masa buka soalan:", (performance.now() - startTime).toFixed(2), "ms");
}

function checkAnswer(selected, correct, questionTitle) {
  clearInterval(timerInterval);
  const feedback = document.getElementById('feedbackText');

  if (selected === correct) {
    points += 10;
    localStorage.setItem('quest_points', points);
    document.getElementById('studentPoints').textContent = points;
    feedback.textContent = "🎉 Tahniah! Jawapan betul (+10 mata)";
    saveProgress(questionTitle, "Selesai (Betul)", 10);
  } else {
    feedback.textContent = "😊 Hampir tepat! Cuba lagi misi seterusnya.";
    saveProgress(questionTitle, "Selesai (Salah)", 0);
  }

  currentQuestIndex++;
  document.getElementById('optionsBox').innerHTML = "";
  document.getElementById('startQuizBtn').classList.remove('hidden');
}

// 4. SIMPAN LOKAL (Reliability / Offline Resilience)
function saveProgress(task, status, score) {
  const record = {
    task,
    status,
    score,
    mode: navigator.onLine ? "Online" : "Offline (Saved Locally)",
    time: new Date().toLocaleTimeString()
  };
  reports.unshift(record);
  localStorage.setItem('quest_reports', JSON.stringify(reports));
}

// 5. MODUL GURU: CIPTA TUGASAN & LIHAT LAPORAN
function createTask() {
  const name = document.getElementById('newTaskName').value.trim();
  const dur = Number(document.getElementById('newTaskTimer').value) || 30;
  if (!name) return alert("Sila masukkan soalan/tugasan!");

  quests.push({ question: name, options: ["Ya", "Tidak"], answer: "Ya", duration: dur });
  document.getElementById('newTaskName').value = "";
  alert("Misi baharu berjaya ditambah untuk pelajar!");
}

function renderReports() {
  const list = document.getElementById('reportList');
  list.innerHTML = "";
  if (reports.length === 0) {
    list.innerHTML = "<li>Belum ada rekod pelajar lagi.</li>";
    return;
  }
  reports.slice(0, 8).forEach(r => {
    const li = document.createElement('li');
    li.textContent = `[${r.time}] ${r.task} — ${r.status} (+${r.score} mata) [${r.mode}]`;
    list.appendChild(li);
  });
}
