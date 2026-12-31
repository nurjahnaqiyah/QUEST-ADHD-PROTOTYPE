function readStored(key, fallback) {
  const value = localStorage.getItem(key);
  if (value === null) return fallback;
  try {
    return JSON.parse(value);
  } catch (error) {
    console.error(`Could not read saved ${key}.`, error);
    return fallback;
  }
}

function persist(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function getUserPointsKey(username) {
  return `quest_points_${username}`;
}
