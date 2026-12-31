// These collections are refreshed from the shared server after sign-in.
let users = [];
let quests = [];
let reports = [];
let categories = [];
let language = localStorage.getItem('quest_language') || 'ms';

// These values describe the current browser session and active student mission.
let currentRole = null;
let currentUser = null;
let currentUserId = null;
let points = 0;
let selectedCategory = null;
let selectedLessonSet = null;
let reviewMode = false;
let activeQuests = [];
let currentQuestIndex = 0;
let editingIndex = null;
let editingUserId = null;
let sessionCorrect = 0;
let sessionWrong = 0;
let sessionScore = 0;
let sessionPending = 0;
let activeLearningSessionId = null;
let answered = false;
let gentleTimerInterval = null;
let gentleTimeLeft = 60;
let gentleTimerFinished = false;
let gentleTimerPaused = false;
