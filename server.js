const fs = require('node:fs');
const http = require('node:http');
const https = require('node:https');
const path = require('node:path');
const {
  createHash,
  pbkdf2Sync,
  randomBytes,
  timingSafeEqual
} = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { defaultUsers, defaultQuests } = require('./js/data.js');

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const DATA_DIRECTORY = path.resolve(process.env.QUEST_DATA_DIR || path.join(__dirname, 'data'));
const DATABASE_PATH = path.join(DATA_DIRECTORY, 'quest.sqlite');
const TLS_CERT_PATH = process.env.TLS_CERT_PATH || '';
const TLS_KEY_PATH = process.env.TLS_KEY_PATH || '';
const TLS_ENABLED = Boolean(TLS_CERT_PATH && TLS_KEY_PATH);
const SESSION_COOKIE = 'quest_session';
const SESSION_HOURS = 12;
const PASSWORD_ITERATIONS = 210000;
const MAX_REQUEST_BYTES = 64 * 1024;
const PUBLIC_DIRECTORY = path.resolve(__dirname);
if (Boolean(TLS_CERT_PATH) !== Boolean(TLS_KEY_PATH)) {
  throw new Error('Set both TLS_CERT_PATH and TLS_KEY_PATH to enable HTTPS.');
}
const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8'
};

  // Create the database schema when the server starts.
fs.mkdirSync(DATA_DIRECTORY, { recursive: true });

const database = new DatabaseSync(DATABASE_PATH);
database.exec(`
  PRAGMA foreign_keys = ON;
  PRAGMA journal_mode = WAL;
  PRAGMA busy_timeout = 5000;

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('student', 'teacher', 'admin')),
    points INTEGER NOT NULL DEFAULT 0 CHECK (points >= 0),
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS categories (
    name TEXT PRIMARY KEY COLLATE NOCASE,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS missions (
    id INTEGER PRIMARY KEY,
    category TEXT NOT NULL REFERENCES categories(name),
    lesson_set TEXT NOT NULL DEFAULT 'Lesson 1',
    question TEXT NOT NULL,
    options TEXT NOT NULL,
    answer_index INTEGER NOT NULL CHECK (answer_index BETWEEN 0 AND 2),
    active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS attempts (
    id INTEGER PRIMARY KEY,
    student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    mission_id INTEGER REFERENCES missions(id) ON DELETE SET NULL,
    category TEXT NOT NULL,
    question TEXT NOT NULL,
    is_correct INTEGER NOT NULL CHECK (is_correct IN (0, 1)),
    points_earned INTEGER NOT NULL DEFAULT 0 CHECK (points_earned >= 0),
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS attempt_requests (
    student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    request_id TEXT NOT NULL,
    result_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (student_id, request_id)
  );

  CREATE INDEX IF NOT EXISTS attempts_by_student ON attempts(student_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS attempts_by_student_mission_status ON attempts(student_id, mission_id, is_correct);
  CREATE INDEX IF NOT EXISTS sessions_by_expiration ON sessions(expires_at);
`);

const BUILT_IN_CATEGORIES = ['math', 'words', 'focus'];

function seedCategories() {
  const addCategory = database.prepare(`
    INSERT OR IGNORE INTO categories (name, created_at)
    VALUES (?, ?)
  `);
  for (const name of BUILT_IN_CATEGORIES) {
    addCategory.run(name, new Date().toISOString());
  }
}

// Rebuild legacy missions for custom categories without losing history.
function migrateMissionCategories() {
  const schema = database.prepare(`
    SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'missions'
  `).get();
  if (!schema || !/CHECK\s*\(\s*category\s+IN/i.test(schema.sql)) return;

  database.exec('PRAGMA foreign_keys = OFF');
  let transactionStarted = false;
  try {
    database.exec('BEGIN IMMEDIATE');
    transactionStarted = true;
    database.exec(`
      CREATE TABLE missions_replacement (
        id INTEGER PRIMARY KEY,
        category TEXT NOT NULL REFERENCES categories(name),
        question TEXT NOT NULL,
        options TEXT NOT NULL,
        answer_index INTEGER NOT NULL CHECK (answer_index BETWEEN 0 AND 2),
        active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
        created_at TEXT NOT NULL
      );
      INSERT INTO missions_replacement
        (id, category, question, options, answer_index, active, created_at)
      SELECT id, category, question, options, answer_index, active, created_at FROM missions;
      DROP TABLE missions;
      ALTER TABLE missions_replacement RENAME TO missions;
    `);
    database.exec('COMMIT');
    transactionStarted = false;
  } catch (error) {
    if (transactionStarted) database.exec('ROLLBACK');
    throw error;
  } finally {
    database.exec('PRAGMA foreign_keys = ON');
  }

  const violations = database.prepare('PRAGMA foreign_key_check').all();
  if (violations.length) throw new Error('Mission category migration left invalid database references.');
}

function migrateMissionLessonSets() {
  const columns = database.prepare('PRAGMA table_info(missions)').all();
  if (columns.some(column => column.name === 'lesson_set')) return;
  database.exec("ALTER TABLE missions ADD COLUMN lesson_set TEXT NOT NULL DEFAULT 'Lesson 1'");
}

// Hash passwords with a random salt and a slow KDF.
function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  const hash = pbkdf2Sync(password, salt, PASSWORD_ITERATIONS, 32, 'sha256').toString('hex');
  return `pbkdf2$${PASSWORD_ITERATIONS}$${salt}$${hash}`;
}

function verifyPassword(password, storedHash) {
  const [algorithm, iterationsText, salt, hashText] = storedHash.split('$');
  if (algorithm !== 'pbkdf2' || !iterationsText || !salt || !hashText) return false;
  const actual = pbkdf2Sync(password, salt, Number(iterationsText), 32, 'sha256');
  const expected = Buffer.from(hashText, 'hex');
  // Compare hashes in constant time.
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

// Demo users and missions are inserted only when their respective tables are empty.
function seedDatabase() {
  const userCount = database.prepare('SELECT COUNT(*) AS count FROM users').get().count;
  if (userCount === 0) {
    const insertUser = database.prepare(`
      INSERT INTO users (username, password_hash, role, created_at)
      VALUES (?, ?, ?, ?)
    `);
    for (const user of defaultUsers) {
      insertUser.run(user.username, hashPassword(user.password), user.role, new Date().toISOString());
    }
  }

  const missionCount = database.prepare('SELECT COUNT(*) AS count FROM missions').get().count;
  if (missionCount === 0) {
    const insertMission = database.prepare(`
      INSERT INTO missions (category, lesson_set, question, options, answer_index, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    for (const mission of defaultQuests) {
      insertMission.run(
        mission.category,
        mission.lessonSet || 'Lesson 1',
        JSON.stringify(mission.question),
        JSON.stringify(mission.options),
        mission.answerIndex,
        new Date().toISOString()
      );
    }
  }
}

seedCategories();
migrateMissionCategories();
migrateMissionLessonSets();
seedDatabase();

// Do not cache account-specific API data.
function json(response, statusCode, value, headers = {}) {
  response.writeHead(statusCode, {
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    ...(TLS_ENABLED ? { 'Strict-Transport-Security': 'max-age=31536000' } : {}),
    ...headers
  });
  response.end(JSON.stringify(value));
}

// Attach HTTP status codes for consistent error responses.
function fail(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

// Limit JSON body size and reject non-object input.
async function readJson(request) {
  let size = 0;
  const chunks = [];
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_REQUEST_BYTES) throw fail(413, 'Request body is too large.');
    chunks.push(chunk);
  }
  if (size === 0) return {};
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw fail(400, 'Request body must be a JSON object.');
    }
    return body;
  } catch (error) {
    if (error.statusCode) throw error;
    throw fail(400, 'Request body must contain valid JSON.');
  }
}

// The browser receives the session token; the database keeps only its one-way digest.
function parseCookie(request, name) {
  const cookieHeader = request.headers.cookie || '';
  const cookie = cookieHeader.split(';').map(part => part.trim()).find(part => part.startsWith(`${name}=`));
  return cookie ? decodeURIComponent(cookie.slice(name.length + 1)) : null;
}

function digestToken(token) {
  // A database leak should not reveal reusable browser session tokens.
  return createHash('sha256').update(token).digest('hex');
}

// Resolve an unexpired session cookie to the current database user.
function currentUser(request) {
  const token = parseCookie(request, SESSION_COOKIE);
  if (!token) return null;
  const row = database.prepare(`
    SELECT users.id, users.username, users.role, users.points
    FROM sessions
    JOIN users ON users.id = sessions.user_id
    WHERE sessions.token_hash = ? AND sessions.expires_at > ?
  `).get(digestToken(token), new Date().toISOString());
  return row || null;
}

// Apply authentication and role checks before protected route logic runs.
function requireUser(request, roles) {
  const user = currentUser(request);
  if (!user) throw fail(401, 'Please sign in again.');
  if (roles && !roles.includes(user.role)) throw fail(403, 'You do not have permission to do that.');
  return user;
}

// Expose only fields the client needs, never the stored password hash.
function publicUser(user) {
  return { id: user.id, username: user.username, role: user.role, points: user.points };
}

// Support bilingual JSON and legacy plain-text questions.
function parseJsonValue(value) {
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

// Student responses omit the answer key so scoring remains authoritative on the server.
function publicMission(row, includeAnswer) {
  const mission = {
    id: row.id,
    category: row.category,
    lessonSet: row.lesson_set,
    question: parseJsonValue(row.question),
    options: JSON.parse(row.options)
  };
  if (includeAnswer) mission.answerIndex = row.answer_index;
  return mission;
}

// Validate records on the server, not just in the form.
function validateMission(body) {
  const category = typeof body.category === 'string'
    ? database.prepare('SELECT name FROM categories WHERE name = ? COLLATE NOCASE').get(body.category)
    : null;
  if (!category) throw fail(400, 'Choose a valid learning path.');
  const requestedLessonSet = typeof body.lessonSet === 'string' ? body.lessonSet.trim() : 'Lesson 1';
  if (!requestedLessonSet || requestedLessonSet.length > 40) {
    throw fail(400, 'Lesson or session names must be between 1 and 40 characters.');
  }
  const existingLessonSet = database.prepare(`
    SELECT lesson_set FROM missions
    WHERE category = ? AND lesson_set = ? COLLATE NOCASE AND active = 1
    LIMIT 1
  `).get(category.name, requestedLessonSet);
  if (typeof body.question !== 'string' || !body.question.trim()) throw fail(400, 'Enter a question.');
  if (!Array.isArray(body.options) || body.options.length !== 3 ||
      body.options.some(option => typeof option !== 'string' || !option.trim())) {
    throw fail(400, 'Enter all three answer choices.');
  }
  if (!Number.isInteger(body.answerIndex) || body.answerIndex < 0 || body.answerIndex > 2) {
    throw fail(400, 'Choose a valid correct answer.');
  }
  return {
    category: category.name,
    lessonSet: existingLessonSet ? existingLessonSet.lesson_set : requestedLessonSet,
    question: body.question.trim(),
    options: body.options.map(option => option.trim()),
    answerIndex: body.answerIndex
  };
}

// Account edits may omit a password to preserve its existing hash.
function validateCategory(body) {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name || name.length > 40) throw fail(400, 'Category names must be between 1 and 40 characters.');
  return name;
}

function validateAccount(body, requirePassword) {
  const username = typeof body.username === 'string' ? body.username.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const roles = ['student', 'teacher', 'admin'];
  if (!username || username.length > 40) throw fail(400, 'Username must be between 1 and 40 characters.');
  if (requirePassword && !password) throw fail(400, 'Enter a password.');
  if (password && password.length > 200) throw fail(400, 'Password is too long.');
  if (!roles.includes(body.role)) throw fail(400, 'Choose a valid role.');
  return { username, password, role: body.role };
}

// Save each answer and point update in one transaction.
function insertAttempt(user, mission, selectedIndex, language, requestId) {
  const correct = selectedIndex === mission.answer_index;
  const pointsEarned = correct ? 10 : 0;
  const timestamp = new Date().toISOString();
  const question = parseJsonValue(mission.question);
  const task = typeof question === 'object' && question !== null
    ? question[language] || question.ms || question.en || ''
    : question;
  database.exec('BEGIN IMMEDIATE');
  try {
    const previous = database.prepare(`
      SELECT result_json FROM attempt_requests WHERE student_id = ? AND request_id = ?
    `).get(user.id, requestId);
    if (previous) {
      const result = JSON.parse(previous.result_json);
      database.exec('COMMIT');
      return result;
    }

    database.prepare(`
      INSERT INTO attempts (student_id, mission_id, category, question, is_correct, points_earned, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(user.id, mission.id, mission.category, String(task), Number(correct), pointsEarned, timestamp);
    if (correct) {
      database.prepare('UPDATE users SET points = points + ? WHERE id = ?').run(pointsEarned, user.id);
    }
    const updatedUser = database.prepare('SELECT points FROM users WHERE id = ?').get(user.id);
    const result = { correct, correctIndex: mission.answer_index, pointsEarned, pointsTotal: updatedUser.points };
    database.prepare(`
      INSERT INTO attempt_requests (student_id, request_id, result_json, created_at)
      VALUES (?, ?, ?, ?)
    `).run(user.id, requestId, JSON.stringify(result), timestamp);
    database.exec('COMMIT');
    return result;
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  }
}

// Summarize lifetime question progress by student, category, and lesson set.
function teacherReports() {
  const students = database.prepare(`
    SELECT users.id, users.username, users.points,
      COALESCE(SUM(attempts.points_earned), 0) AS earned_points,
      MAX(attempts.created_at) AS last_active
    FROM users
    LEFT JOIN attempts ON attempts.student_id = users.id
    WHERE users.role = 'student'
    GROUP BY users.id
    ORDER BY users.username COLLATE NOCASE
  `).all();

  const questionProgressRows = database.prepare(`
    SELECT question_progress.category, question_progress.lesson_set,
      COUNT(*) AS questions_attempted,
      SUM(question_progress.is_correct) AS correct_questions
    FROM (
      SELECT attempts.category,
        COALESCE(missions.lesson_set, 'Lesson 1') AS lesson_set,
        attempts.mission_id,
        attempts.question,
        MAX(attempts.is_correct) AS is_correct
      FROM attempts
      LEFT JOIN missions ON missions.id = attempts.mission_id
      WHERE attempts.student_id = ?
      GROUP BY attempts.category, COALESCE(missions.lesson_set, 'Lesson 1'),
        attempts.mission_id, attempts.question
    ) AS question_progress
    GROUP BY question_progress.category, question_progress.lesson_set
    ORDER BY question_progress.category COLLATE NOCASE,
      question_progress.lesson_set COLLATE NOCASE
  `);

  return students.map(student => {
    const questionProgress = questionProgressRows.all(student.id).map(row => ({
      category: row.category,
      lessonSet: row.lesson_set,
      correct: row.correct_questions,
      incorrect: row.questions_attempted - row.correct_questions
    }));
    const correctQuestions = questionProgress.reduce((total, set) => total + set.correct, 0);
    const incorrectQuestions = questionProgress.reduce((total, set) => total + set.incorrect, 0);
    const questionsAttempted = correctQuestions + incorrectQuestions;
    return {
      id: student.id,
      username: student.username,
      points: student.points,
      questionsAttempted,
      correctQuestions,
      incorrectQuestions,
      accuracy: questionsAttempted
        ? Math.round((correctQuestions / questionsAttempted) * 100)
        : 0,
      earnedPoints: student.earned_points,
      lastActive: student.last_active,
      questionProgress
    };
  });
}

async function handleApi(request, response, url) {
  const { pathname } = url;

  // Distinguish server availability from browser connectivity.
  if (pathname === '/api/health' && request.method === 'GET') {
    return json(response, 200, { status: 'ok' });
  }

  // Manage the HttpOnly browser session.
  if (pathname === '/api/login' && request.method === 'POST') {
    const body = await readJson(request);
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const user = database.prepare('SELECT * FROM users WHERE username = ? COLLATE NOCASE').get(username);
    if (!user || !verifyPassword(password, user.password_hash)) throw fail(401, 'Username or password is incorrect.');

    // Store only a token digest; send the token in an HttpOnly cookie.
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + SESSION_HOURS * 60 * 60 * 1000).toISOString();
    database.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
      .run(digestToken(token), user.id, expiresAt);
    const secureAttribute = request.socket.encrypted ? '; Secure' : '';
    return json(response, 200, { user: publicUser(user) }, {
      'Set-Cookie': `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_HOURS * 60 * 60}${secureAttribute}`
    });
  }

  if (pathname === '/api/logout' && request.method === 'POST') {
    const token = parseCookie(request, SESSION_COOKIE);
    if (token) database.prepare('DELETE FROM sessions WHERE token_hash = ?').run(digestToken(token));
    const secureAttribute = request.socket.encrypted ? '; Secure' : '';
    return json(response, 200, { ok: true }, {
      'Set-Cookie': `${SESSION_COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secureAttribute}`
    });
  }

  if (pathname === '/api/me' && request.method === 'GET') {
    return json(response, 200, { user: publicUser(requireUser(request)) });
  }

  if (pathname === '/api/categories' && request.method === 'GET') {
    // Include empty custom paths for teacher mission assignment.
    requireUser(request);
    const categories = database.prepare(`
      SELECT categories.name,
        categories.name IN ('math', 'words', 'focus') AS is_builtin,
        COUNT(missions.id) AS mission_count
      FROM categories
      LEFT JOIN missions ON missions.category = categories.name AND missions.active = 1
      GROUP BY categories.name
      ORDER BY CASE categories.name
        WHEN 'math' THEN 0 WHEN 'words' THEN 1 WHEN 'focus' THEN 2 ELSE 3
      END, categories.name COLLATE NOCASE
    `).all().map(category => ({
      name: category.name,
      isBuiltIn: Boolean(category.is_builtin),
      missionCount: category.mission_count
    }));
    return json(response, 200, { categories });
  }

  if (pathname === '/api/categories' && request.method === 'POST') {
    // Keep teacher-entered category names unchanged across languages.
    requireUser(request, ['teacher']);
    const name = validateCategory(await readJson(request));
    if (database.prepare('SELECT 1 FROM categories WHERE name = ? COLLATE NOCASE').get(name)) {
      throw fail(409, 'That category already exists.');
    }
    database.prepare('INSERT INTO categories (name, created_at) VALUES (?, ?)')
      .run(name, new Date().toISOString());
    return json(response, 201, {
      category: { name, isBuiltIn: false, missionCount: 0 }
    });
  }

  // Student responses omit answer keys.
  if (pathname === '/api/missions' && request.method === 'GET') {
    const user = requireUser(request);
    const missions = database.prepare('SELECT * FROM missions WHERE active = 1 ORDER BY id').all();
    const completedMissionIds = user.role === 'student'
      ? new Set(database.prepare(`
          SELECT DISTINCT mission_id
          FROM attempts
          WHERE student_id = ? AND is_correct = 1 AND mission_id IS NOT NULL
        `).all(user.id).map(attempt => attempt.mission_id))
      : null;
    return json(response, 200, {
      missions: missions.map(mission => ({
        ...publicMission(mission, user.role !== 'student'),
        ...(completedMissionIds ? { completed: completedMissionIds.has(mission.id) } : {})
      }))
    });
  }

  // Score student answers on the server.
  if (pathname === '/api/attempts' && request.method === 'POST') {
    const user = requireUser(request, ['student']);
    const body = await readJson(request);
    if (!Number.isInteger(body.missionId) || !Number.isInteger(body.selectedIndex) ||
        body.selectedIndex < 0 || body.selectedIndex > 2) {
      throw fail(400, 'Choose one of the available answers.');
    }
    if (body.language !== 'ms' && body.language !== 'en') throw fail(400, 'Choose a supported language.');
    if (typeof body.requestId !== 'string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.requestId)) {
      throw fail(400, 'This answer could not be identified. Please try again.');
    }
    const requestId = body.requestId.toLowerCase();
    const previous = database.prepare(`
      SELECT result_json FROM attempt_requests WHERE student_id = ? AND request_id = ?
    `).get(user.id, requestId);
    if (previous) return json(response, 200, JSON.parse(previous.result_json));
    const mission = database.prepare('SELECT * FROM missions WHERE id = ? AND active = 1').get(body.missionId);
    if (!mission) throw fail(404, 'This mission is no longer available. Refresh and try again.');
    return json(response, 201, insertAttempt(user, mission, body.selectedIndex, body.language, requestId));
  }

  // Reports are teacher-only and aggregate attempts by student rather than by activity.
  if (pathname === '/api/reports' && request.method === 'GET') {
    requireUser(request, ['teacher']);
    return json(response, 200, { students: teacherReports() });
  }

  // Soft deletion preserves attempts in reports.
  if (pathname === '/api/missions' && request.method === 'POST') {
    requireUser(request, ['teacher']);
    const mission = validateMission(await readJson(request));
    const result = database.prepare(`
      INSERT INTO missions (category, lesson_set, question, options, answer_index, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      mission.category,
      mission.lessonSet,
      mission.question,
      JSON.stringify(mission.options),
      mission.answerIndex,
      new Date().toISOString()
    );
    const saved = database.prepare('SELECT * FROM missions WHERE id = ?').get(Number(result.lastInsertRowid));
    return json(response, 201, { mission: publicMission(saved, true) });
  }

  const missionMatch = pathname.match(/^\/api\/missions\/(\d+)$/);
  if (missionMatch && request.method === 'PUT') {
    requireUser(request, ['teacher']);
    const mission = validateMission(await readJson(request));
    const missionId = Number(missionMatch[1]);
    database.exec('BEGIN IMMEDIATE');
    let saved;
    try {
      const existing = database.prepare('SELECT id FROM missions WHERE id = ? AND active = 1').get(missionId);
      if (!existing) throw fail(404, 'Mission not found.');
      database.prepare('UPDATE missions SET active = 0 WHERE id = ?').run(missionId);
      const result = database.prepare(`
        INSERT INTO missions (category, lesson_set, question, options, answer_index, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(
        mission.category,
        mission.lessonSet,
        mission.question,
        JSON.stringify(mission.options),
        mission.answerIndex,
        new Date().toISOString()
      );
      saved = database.prepare('SELECT * FROM missions WHERE id = ?').get(Number(result.lastInsertRowid));
      database.exec('COMMIT');
    } catch (error) {
      database.exec('ROLLBACK');
      throw error;
    }
    return json(response, 200, { mission: publicMission(saved, true) });
  }

  if (missionMatch && request.method === 'DELETE') {
    requireUser(request, ['teacher']);
    const result = database.prepare('UPDATE missions SET active = 0 WHERE id = ? AND active = 1')
      .run(Number(missionMatch[1]));
    if (result.changes === 0) throw fail(404, 'Mission not found.');
    return json(response, 200, { ok: true });
  }

  // Only admins manage accounts; never expose password hashes.
  if (pathname === '/api/users' && request.method === 'GET') {
    requireUser(request, ['admin']);
    const users = database.prepare('SELECT id, username, role FROM users ORDER BY username COLLATE NOCASE').all();
    return json(response, 200, { users });
  }

  if (pathname === '/api/users' && request.method === 'POST') {
    requireUser(request, ['admin']);
    const account = validateAccount(await readJson(request), true);
    const result = database.prepare(`
      INSERT INTO users (username, password_hash, role, created_at)
      VALUES (?, ?, ?, ?)
    `).run(account.username, hashPassword(account.password), account.role, new Date().toISOString());
    const user = database.prepare('SELECT id, username, role FROM users WHERE id = ?')
      .get(Number(result.lastInsertRowid));
    return json(response, 201, { user });
  }

  const userMatch = pathname.match(/^\/api\/users\/(\d+)$/);
  if (userMatch && request.method === 'PUT') {
    const actor = requireUser(request, ['admin']);
    const userId = Number(userMatch[1]);
    const existing = database.prepare('SELECT id, username, role FROM users WHERE id = ?').get(userId);
    if (!existing) throw fail(404, 'Account not found.');
    const account = validateAccount(await readJson(request), false);
    if (actor.id === userId && account.role !== actor.role) {
      throw fail(400, 'You cannot change the role of the account currently in use.');
    }
    if (account.password) {
      database.prepare('UPDATE users SET username = ?, password_hash = ?, role = ? WHERE id = ?')
        .run(account.username, hashPassword(account.password), account.role, userId);
    } else {
      database.prepare('UPDATE users SET username = ?, role = ? WHERE id = ?')
        .run(account.username, account.role, userId);
    }
    const user = database.prepare('SELECT id, username, role FROM users WHERE id = ?').get(userId);
    return json(response, 200, { user });
  }

  if (userMatch && request.method === 'DELETE') {
    const actor = requireUser(request, ['admin']);
    const userId = Number(userMatch[1]);
    if (actor.id === userId) throw fail(400, 'You cannot delete the account currently in use.');
    const target = database.prepare('SELECT id, role FROM users WHERE id = ?').get(userId);
    if (!target) throw fail(404, 'Account not found.');
    if (target.role === 'admin' && database.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'admin'").get().count <= 1) {
      throw fail(400, 'At least one admin account must remain.');
    }
    database.prepare('DELETE FROM users WHERE id = ?').run(userId);
    return json(response, 200, { ok: true });
  }

  throw fail(404, 'API route not found.');
}

function serveStatic(request, response, url) {
  // Restrict static serving to app assets.
  const requestedPath = url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname);
  const filePath = path.resolve(PUBLIC_DIRECTORY, `.${requestedPath}`);
  if (!filePath.startsWith(`${PUBLIC_DIRECTORY}${path.sep}`) &&
      filePath !== path.join(PUBLIC_DIRECTORY, 'index.html')) {
    throw fail(403, 'File access denied.');
  }
  const extension = path.extname(filePath).toLowerCase();
  if (!MIME_TYPES[extension] || !fs.existsSync(filePath)) throw fail(404, 'File not found.');
  const content = fs.readFileSync(filePath);
  response.writeHead(200, {
    'Cache-Control': 'no-cache',
    'Content-Type': MIME_TYPES[extension],
    'X-Content-Type-Options': 'nosniff',
    ...(TLS_ENABLED ? { 'Strict-Transport-Security': 'max-age=31536000' } : {})
  });
  response.end(content);
}

const requestHandler = (request, response) => {
  const protocol = request.socket.encrypted ? 'https' : 'http';
  const url = new URL(request.url, `${protocol}://${request.headers.host || 'localhost'}`);
  // Route API calls separately from static requests.
  Promise.resolve().then(() => {
    if (url.pathname.startsWith('/api/')) return handleApi(request, response, url);
    if (request.method !== 'GET') throw fail(405, 'Method not allowed.');
    return serveStatic(request, response, url);
  }).catch(error => {
    if (response.headersSent) {
      response.destroy(error);
      return;
    }
    const isUniqueConstraint = error.errcode === 2067 || error.errcode === 1555;
    const statusCode = error.statusCode || (isUniqueConstraint ? 409 : 500);
    if (statusCode >= 500) console.error(error);
    const message = statusCode === 409
      ? 'That username is already in use.'
      : statusCode >= 500
        ? 'The server could not complete the request.'
        : error.message || 'Request failed.';
    json(response, statusCode, { error: message });
  });
};

const server = TLS_ENABLED
  ? https.createServer({
    cert: fs.readFileSync(TLS_CERT_PATH),
    key: fs.readFileSync(TLS_KEY_PATH)
  }, requestHandler)
  : http.createServer(requestHandler);

server.listen(PORT, HOST, () => {
  const protocol = TLS_ENABLED ? 'https' : 'http';
  console.log(`Quest ADHD classroom server listening on ${protocol}://${HOST}:${PORT}`);
  console.log(`SQLite database: ${DATABASE_PATH}`);
  console.log('Demo accounts: student/123, teacher/123, admin/123');
});

// Close SQLite after active requests finish.
function shutdown() {
  server.close(() => {
    database.close();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
