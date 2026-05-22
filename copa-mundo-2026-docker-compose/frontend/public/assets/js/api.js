// Wrappers das chamadas à API Node/Express
const API = (() => {
  async function call(path, opts = {}) {
    const res = await fetch(`/api/${path}`, {
      method: opts.method || 'GET',
      credentials: 'same-origin',
      headers: opts.body ? { 'Content-Type': 'application/json' } : {},
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });
    let data = {};
    try { data = await res.json(); } catch (_) {}
    if (!res.ok) throw new Error(data.error || `Erro ${res.status}`);
    return data;
  }

  return {
    register: (username, password) => call('register', { method: 'POST', body: { username, password } }),
    login:    (username, password) => call('login',    { method: 'POST', body: { username, password } }),
    logout:   () => call('logout', { method: 'POST' }),
    session:  () => call('session'),
    getState: () => call('state'),
    saveState:(state) => call('state', { method: 'POST', body: { state } }),
    getEliminated: () => call('eliminated'),
    saveEliminated:(phase, teams) => call('eliminated', { method: 'POST', body: { phase, teams } }),
    saveMatch:(payload) => call('save_match', { method: 'POST', body: payload })
  };
})();
