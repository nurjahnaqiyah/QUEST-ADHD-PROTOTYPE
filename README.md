# Quest ADHD - PPDK USM

Quest ADHD is a bilingual (Bahasa Melayu and English) learning-game prototype for short, encouraging activities. It includes student missions, teacher-created activities, per-student reports, and an admin account manager. A Node.js server and shared SQLite database let classroom devices use the same accounts, missions, points, and attempt history.

> **Prototype notice:** This is intended for a trusted classroom demonstration on a local network. HTTP is the default; optional HTTPS can be enabled with a trusted certificate. The prototype does not encrypt its SQLite database at rest, guarantee 99% uptime, or replace backups and monitoring. Do not use real sensitive student information.

## Start the classroom server

1. Install Node.js 22.13 or newer on the computer that will host the classroom data.
2. Download or clone this repository.
3. In a terminal, change to the project folder and run:

   ```powershell
   node server.js
   ```

4. On the server computer, open `http://localhost:3000`.
5. On each student or teacher device connected to the same Wi-Fi, open `http://<server-computer-LAN-IP>:3000`. For example, if the server computer's local address is `192.168.1.25`, use `http://192.168.1.25:3000`.
6. If another device cannot connect, allow Node.js through the server computer's firewall on the private classroom network. Keep the server running while the class uses Quest ADHD.

No npm packages or build step are needed. The server creates `data/quest.sqlite` on first run and seeds demo accounts and starter missions. Keep this file on the server computer; it contains the shared classroom data. Back it up while the server is stopped. Set `QUEST_DATA_DIR` before starting the server to place the database in another directory.

### Optional HTTPS

The server can use a PEM certificate and private key supplied by the host. The certificate must be trusted by client devices and valid for the hostname they use:

```powershell
$env:TLS_CERT_PATH = 'C:\certs\quest-cert.pem'
$env:TLS_KEY_PATH = 'C:\certs\quest-key.pem'
node server.js
```

With both values set, open Quest ADHD using `https://<server-hostname>:3000`. The server marks its session cookie `Secure` and enables HSTS. If either path is missing, startup fails rather than silently claiming HTTPS. HTTPS protects network traffic; it does not encrypt the SQLite file.

### Demo accounts

| Role | Username | Password |
| --- | --- | --- |
| Student | `student` | `123` |
| Teacher | `teacher` | `123` |
| Admin | `admin` | `123` |

These are public demo credentials. Change them before a classroom demonstration and do not enter real student names or sensitive information.

## Student guide

1. Sign in with an account created by the admin.
2. Optionally turn on the gentle 60-second timer. It never ends a mission or marks an answer wrong, and pauses while taking a break.
3. Pick a learning path, then choose a lesson or session set.
4. Start the set and answer its questions. Questions answered correctly are skipped next time; missed questions remain available to practise. Use **Review completed questions** to repeat questions you have already answered correctly.
5. Use **Hear it** to read the question aloud, or **Take a little break** to pause.
6. Finish the set to see the summary, retry missed questions, or choose another set.

Correct answers earn 10 stars. Points and attempts are saved to the shared server database for the signed-in student. If the connection drops after sign-in, answers can be saved in that browser and synced when the connection returns; their scores are checked after sync.
Use **Refresh questions** on the path or set screen to load lesson sets and questions added while you are signed in.

## Teacher guide

Sign in as `teacher` to:

- Choose a learning path, then choose or add a lesson/session set in the mission form. Save questions to keep building that set during teaching. The mission list is grouped by category and set.
- Choose **Add a new category** from the Learning path dropdown to create a path. Names remain as entered. Students can refresh their question list to load new paths, sets, and questions.
- Lesson/session sets are shared with all student accounts; this prototype does not assign sets to separate classroom groups.
- Review each student's accuracy, correct and incorrect question counts, points, and progress by learning path and lesson/session set.
- Expand **View progress by lesson set** for correct and incorrect counts. Each question is counted once and considered correct after the student answers it correctly; question text and per-answer star values are not shown.
- Use **Print report** to print or save the report as a PDF through the browser's print dialog.

Reports use each student's full attempt history to calculate question progress. Teacher-created question and set names are saved as entered; they are not automatically translated.

## Admin guide

Sign in as `admin` to add, edit, or delete accounts. When editing an account, leave the password blank to keep its existing password. Admin accounts cannot remove their own account, change their own role, or delete the final admin account.

## Language and speech

The interface supports English and Bahasa Melayu. Use the globe menu to switch. If a Malay speech voice is missing, press **Hear it** to open the voice setup guide. It includes steps for Windows, Android, and Apple devices. Voice availability depends on the operating system, browser, and installed speech engine.

## Data and limitations

- User accounts, hashed passwords, missions, points, and attempts are stored in the shared SQLite database on the server computer.
- Each device has its own browser session. Students can use the same account from another classroom device and see their server-saved points and progress.
- During a connection loss, pending answers are stored in that browser's local storage and synced after the same student signs in again. This queue is not encrypted, is not shared across devices, and can be lost if browser data is cleared.
- The server must be running and reachable over the classroom network for sign-in and game actions.
- HTTPS is optional and requires a trusted certificate. The SQLite database is not encrypted at rest, and this prototype does not guarantee a specific uptime or automatically replicate/restore database backups.
- Use only a trusted classroom network and demo data. Do not expose the server to the public internet or enter personally identifiable or sensitive student information.
- Clearing browser site data signs out that device but does not remove the server database. To back up classroom records, stop the server and copy `data/quest.sqlite` to a secure location.

## Project layout

```text
VIVA_PREPARATION.md Viva talking points, demo flow, and limitations
index.html       App pages and dialogs
style.css        Layout, responsive styling, and reduced-motion preferences
app.js           Startup and event wiring
server.js        HTTP server, authentication, API, and SQLite persistence
js/
  data.js        Interface translations and starter missions
  state.js       Shared app state
  i18n.js        Language switching and localized text
  api.js         Same-origin JSON API helper
  offline.js     Per-student pending-answer queue and retry
  audio.js       Speech, sound effects, and celebration animation
  auth.js        Sign-in, sign-out, and role-based view selection
  student.js     Learning paths, answers, rewards, and student progress
  teacher.js     Mission management and per-student reports
  admin.js       Account management
```

## For development

- Edit UI translations in both `ms` and `en` objects in `js/data.js`.
- Add starter activities to `defaultQuests` in `js/data.js`.
- Put student interaction changes in `js/student.js`; teacher and admin functionality belongs in their respective modules.
- Check JavaScript syntax with `node --check server.js`, `node --check app.js`, and `node --check js\\<file>.js`.

## Nota ringkas dalam Bahasa Melayu

- Guru menjalankan `node server.js` pada komputer pelayan. Peranti kelas membuka alamat IP rangkaian komputer itu pada port 3000.
- Pelajar log masuk menggunakan akaun yang disediakan admin, menjawab misi dan mengumpul 10 bintang bagi setiap jawapan betul.
- Guru boleh mencipta misi dan melihat laporan mengikut pelajar, termasuk ketepatan, mata, laluan pembelajaran dan cubaan terkini.
- Data dikongsi melalui pangkalan data SQLite pada komputer pelayan. Pelayan mesti berjalan supaya peranti lain boleh menggunakannya.
- Ini prototaip rangkaian kelas, bukan sistem untuk internet awam atau maklumat peribadi sebenar.
