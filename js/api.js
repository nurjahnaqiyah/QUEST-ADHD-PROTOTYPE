// All account, mission, and learning data goes through the same-origin classroom API.
async function apiRequest(path, options = {}) {
  const headers = new Headers(options.headers || {});
  const request = { ...options, headers, credentials: 'same-origin' };
  // Accept plain objects from feature code and encode them consistently as JSON.
  if (options.body && typeof options.body !== 'string') {
    headers.set('Content-Type', 'application/json');
    request.body = JSON.stringify(options.body);
  }

  let response;
  try {
    response = await fetch(path, request);
  } catch (error) {
    throw new Error(t('serverUnavailable'));
  }

  let result = {};
  if (response.status !== 204) {
    try {
      result = await response.json();
    } catch {
      throw new Error(t('serverUnavailable'));
    }
  }
  if (!response.ok) {
    // Keep HTTP status for routes that handle expected 401 responses.
    const error = new Error(result.error || t('requestFailed'));
    error.status = response.status;
    throw error;
  }
  return result;
}
