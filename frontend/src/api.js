// All requests go through Vite's proxy. API keys never enter the browser.
export async function api(path, options = {}) {
  let response;
  try {
    response = await fetch(`/api${path}`, {
      ...options,
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...options.headers },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new Error('Cannot reach the server. Check your connection and that FastAPI is running.');
  }

  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401 && !path.startsWith('/auth')) {
      window.dispatchEvent(new Event('session-expired'));
    }
    const detail = Array.isArray(data?.detail)
      ? data.detail.map((item) => `${item.loc.at(-1)}: ${item.msg}`).join('. ')
      : data?.detail;
    const error = new Error(detail || 'Something went wrong. Check that the backend is running and try again.');
    error.status = response.status;
    throw error;
  }
  return data;
}
