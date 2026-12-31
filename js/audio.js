// Speech synthesis exposes system-installed voices, which may load asynchronously.
function speakQuestion() {
  if (!('speechSynthesis' in window)) {
    window.alert(t('noSpeech'));
    return;
  }

  const synthesis = window.speechSynthesis;
  const selectedLanguage = language;
  const text = document.getElementById('questionText').textContent;
  const locale = selectedLanguage === 'ms' ? 'ms-MY' : 'en-US';
  synthesis.cancel();

  let finished = false;
  let voiceTimeout;
  const speakWithAvailableVoice = () => {
    const voices = synthesis.getVoices();
    if (!voices.length) return false;

    const prefix = selectedLanguage === 'ms' ? 'ms' : 'en';
    const voice = voices.find(candidate => candidate.lang.toLowerCase().startsWith(prefix));
    // Do not let the browser silently read Malay text with its default English voice.
    if (selectedLanguage === 'ms' && !voice) {
      finished = true;
      synthesis.removeEventListener('voiceschanged', onVoicesChanged);
      window.clearTimeout(voiceTimeout);
      showSpeechHelp();
      return true;
    }

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = voice ? voice.lang : locale;
    utterance.rate = 0.85;
    if (voice) utterance.voice = voice;
    finished = true;
    synthesis.removeEventListener('voiceschanged', onVoicesChanged);
    window.clearTimeout(voiceTimeout);
    synthesis.speak(utterance);
    return true;
  };
  const onVoicesChanged = () => speakWithAvailableVoice();

  if (speakWithAvailableVoice()) return;

  // Wait briefly for browsers that populate their voice list after page load.
  synthesis.addEventListener('voiceschanged', onVoicesChanged);
  voiceTimeout = window.setTimeout(() => {
    if (finished) return;
    finished = true;
    synthesis.removeEventListener('voiceschanged', onVoicesChanged);
    if (selectedLanguage === 'ms') {
      showSpeechHelp();
      return;
    }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = locale;
    utterance.rate = 0.85;
    synthesis.speak(utterance);
  }, 1500);
}

function showSpeechHelp() {
  const dialog = document.getElementById('speechHelpDialog');
  if (dialog.open) return;
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
}

function closeSpeechHelp() {
  const dialog = document.getElementById('speechHelpDialog');
  if (typeof dialog.close === 'function' && dialog.open) dialog.close();
  else dialog.removeAttribute('open');
}

function playSound(type) {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;
  const context = new AudioContext();
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.connect(gain);
  gain.connect(context.destination);
  const notes = type === 'correct' ? [523, 659, 784] : type === 'complete' ? [523, 659, 784, 1047] : [392, 349];
  oscillator.type = 'sine';
  notes.forEach((note, index) => oscillator.frequency.setValueAtTime(note, context.currentTime + index * 0.12));
  gain.gain.setValueAtTime(0.08, context.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + notes.length * 0.14);
  oscillator.start();
  oscillator.stop(context.currentTime + notes.length * 0.14);
  // Close the audio context after playback to avoid leaks.
  oscillator.onended = () => context.close();
}

// Keep the celebration small and skip it when the learner requests reduced motion.
function launchConfetti() {
  const colors = ['#f6c85f', '#69c5a1', '#6d9ee8', '#f08c77'];
  for (let index = 0; index < 32; index += 1) {
    const piece = document.createElement('span');
    piece.className = 'confetti-piece';
    piece.style.left = `${Math.random() * 100}vw`;
    piece.style.backgroundColor = colors[index % colors.length];
    piece.style.animationDelay = `${Math.random() * 0.3}s`;
    document.body.appendChild(piece);
    window.setTimeout(() => piece.remove(), 2200);
  }
}
