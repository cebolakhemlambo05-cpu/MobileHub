(function () {
  const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';

  // Build the list of base URLs – localhost FIRST when on local machine
  let bases = [];
  if (isLocal) {
    bases.push('http://localhost:3002');        // first priority
  }
  // Then add the configured URL (if any) or fallback
  const configured = window.MOBILEHUB_API_URL || 'https://mobilehub-3awo.onrender.com';
  if (configured && !bases.includes(configured)) bases.push(configured);

  // Add other common local ports (just in case)
  if (isLocal) {
    ['3001', '4000', '4001', '4002'].forEach(port => {
      const url = `http://localhost:${port}`;
      if (!bases.includes(url)) bases.push(url);
    });
  }

  // Remove duplicates
  bases = [...new Set(bases)];

  window.MOBILEHUB = window.MOBILEHUB || {};
  window.MOBILEHUB.apiBases = bases;
  window.MOBILEHUB.resolvedApiBase = null;

  window.MOBILEHUB.getToken = function () { return localStorage.getItem('token'); };
  window.MOBILEHUB.getUser = function () {
    try { return JSON.parse(localStorage.getItem('user') || 'null'); } catch { return null; }
  };
  window.MOBILEHUB.setSession = function (token, user) {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
  };
  window.MOBILEHUB.clearSession = function () {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  };

  window.MOBILEHUB.apiFetch = async function (path, options) {
    const opts = options || {};
    const token = window.MOBILEHUB.getToken();
    const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
    if (token) headers.Authorization = `Bearer ${token}`;

    const candidates = window.MOBILEHUB.resolvedApiBase
      ? [window.MOBILEHUB.resolvedApiBase, ...window.MOBILEHUB.apiBases.filter((b) => b !== window.MOBILEHUB.resolvedApiBase)]
      : window.MOBILEHUB.apiBases;

    let lastError = null;
    for (const base of candidates) {
      try {
        const response = await fetch(`${base}${path}`, { ...opts, headers, cache: 'no-store' });
        const type = response.headers.get('content-type') || '';
        const data = type.includes('application/json') ? await response.json() : await response.text();

        if (response.status === 401 && token) {
          window.MOBILEHUB.clearSession();
          const next = encodeURIComponent(window.location.pathname.split('/').pop() + window.location.search);
          window.location.href = `login.html?next=${next}`;
          throw new Error('Your session expired — please log in again.');
        }
        if (!response.ok) {
          const err = new Error(data && (data.error || data.message) || `Request failed with status ${response.status}`);
          err.status = response.status;
          lastError = err;
          // If it's a 4xx error, don't retry – throw immediately
          if (response.status < 500) throw err;
          continue;
        }
        window.MOBILEHUB.resolvedApiBase = base;
        return data;
      } catch (error) {
        lastError = error;
        if (error && error.status && error.status < 500) throw error;
      }
    }
    throw lastError || new Error('Could not reach the MobileHub backend.');
  };

  window.MOBILEHUB.formatZAR = function (amount) {
    return `R${Number(amount).toLocaleString('en-ZA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  window.MOBILEHUB.escapeHtml = function (value) {
    return String(value ?? '').replace(/[&<>'"]/g, (c) => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', "'":'&#39;', '"':'&quot;' }[c]));
  };
})();