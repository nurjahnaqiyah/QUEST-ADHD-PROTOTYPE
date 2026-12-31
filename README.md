# Quest ADHD - PPDK USM

Quest is a bilingual (Bahasa Melayu and English) learning-game prototype for short, encouraging learning activities. It includes student missions, teacher-created activities and progress reports, and a demo admin account manager.

> **Prototype notice:** Quest runs entirely in the browser. Accounts, passwords, points, missions, and progress are stored in that browser's local storage. This is not a secure, multi-device production system.

## Run Quest

1. Download or clone this repository.
2. Open `index.html` in a recent browser (Chrome or Edge recommended).
3. Choose the interface language from the globe menu.
4. Sign in with one of the demo accounts below.

No package installation or build step is required. Keep the `js` folder next to `index.html`; the page loads its scripts from that folder.

### Demo accounts

| Role | Username | Password |
| --- | --- | --- |
| Student | `student` | `123` |
| Teacher | `teacher` | `123` |
| Admin | `admin` | `123` |

These are public demo credentials, not private accounts. Do not use real or sensitive information.

## Student guide

1. Sign in as `student`.
2. Optionally turn on the gentle 60-second timer. It never ends a mission or marks an answer wrong, and pauses while taking a break.
3. Pick a learning path: Number garden, Word meadow, or Thinking trail.
4. Press **Start mission**, choose an answer, and read or listen to the feedback.
5. Use **Hear it** to read the question aloud, or **Take a little break** to pause.
6. Finish the short mission to see the summary, then retry the path or choose another.

Correct answers earn 10 stars. Stars and attempts remain in this browser after refresh.

## Teacher guide

Sign in as `teacher` to:

- Create a mission by selecting a learning path, entering a question and three answer choices, and selecting the correct choice.
- Edit or delete missions in the mission list.
- Review student attempts, correct answers, and stars in Learning progress.
- Use **Print report** to print or save the report as a PDF through the browser's print dialog.

Missions created here are saved in the current browser. The prototype stores the question and answers as entered; it does not automatically translate teacher-created content.

## Admin guide

Sign in as `admin` to add, edit, or remove demo accounts. The admin screen also warns that these local role checks and browser-stored passwords are not production security.

## Language and speech

The interface supports English and Bahasa Melayu. Use the globe menu to switch; the choice is remembered in this browser.

If a Malay speech voice is missing, the device may read no Malay audio. Press **Hear it** to open the voice setup guide, which includes steps for Windows, Android, and iPhone/iPad. The guide only opens from the audio button when Quest cannot find a Malay voice. Follow the relevant device steps, then return to the mission and try **Hear it** again. Voice availability depends on the operating system, browser, and installed speech engine.

## Points and saved data

- **Points are per account on this browser/device.** Quest stores them under a browser-local key based on the username, so two accounts have separate point totals on this device.
- **Points do not sync across devices or browsers.** Signing into the same username somewhere else will not bring its points along.
- Missions and accounts are also local to this browser. Progress reports are stored locally and grouped by student username for the teacher dashboard.
- Clearing this browser's site data removes the locally saved Quest data. Private/incognito windows may also discard it when closed.

## Project layout

```text
index.html       App pages and dialogs
style.css        Layout, responsive styling, and reduced-motion preferences
app.js           Startup and event wiring
js/
  data.js        Interface translations and starter missions
  storage.js     Browser local-storage helpers
  state.js       Shared app state
  i18n.js        Language switching and localized text
  audio.js       Speech, sound effects, and celebration animation
  auth.js        Sign-in, sign-out, and role-based view selection
  student.js     Learning paths, answers, rewards, and student progress
  teacher.js     Mission management and progress reports
  admin.js       Demo account management
```

Scripts are loaded in dependency order at the bottom of `index.html`. Keep the script tags in order when adding or moving modules.

## For development

- Edit a translation in both `ms` and `en` objects in `js/data.js`.
- Add starter activities to `defaultQuests` in `js/data.js`.
- Put student interaction changes in `js/student.js`; teacher and admin functionality belongs in their respective modules.
- Check JavaScript syntax with `node --check app.js` and `node --check js\<file>.js`.

## Nota ringkas dalam Bahasa Melayu

- Buka `index.html`, pilih bahasa, kemudian log masuk menggunakan akaun demo di atas.
- Pelajar memilih laluan pembelajaran, menjawab soalan, dan mengumpul 10 bintang bagi setiap jawapan yang betul.
- Guru boleh mencipta misi dan melihat atau mencetak laporan kemajuan. Admin boleh mengurus akaun demo.
- Mata disimpan mengikut nama akaun **dalam pelayar/peranti yang sama sahaja**. Data tidak disegerakkan ke peranti lain.
- Jika suara Bahasa Melayu tiada, tekan **Dengar soalan** untuk membuka panduan pemasangan suara bagi peranti.
- Ini prototaip setempat, bukan sistem akaun selamat. Jangan simpan maklumat peribadi sebenar.
