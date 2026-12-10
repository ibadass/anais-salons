export function initAuth(onAuthenticated) {
  const panel = document.getElementById('auth-panel');
  if (location.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(location.hostname) || location.port !== '4177') return;
  const form = document.getElementById('auth-form');
  const logout = document.getElementById('auth-logout');
  const status = document.getElementById('auth-status');
  panel.hidden = false;
  async function request(path, options = {}) {
    const response = await fetch(`./api/auth/${path}`, {
      ...options,
      headers: { 'X-Local-Sync': '1', ...options.headers },
      cache: 'no-store'
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || `Erreur HTTP ${response.status}`);
    return body;
  }
  function render(authenticated) {
    form.hidden = authenticated;
    logout.hidden = !authenticated;
    status.textContent = authenticated ? 'Connecté à la synchronisation locale.' : 'Connecte-toi pour synchroniser.';
    if (authenticated) onAuthenticated();
  }
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const password = document.getElementById('auth-password');
    try {
      await request('login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: document.getElementById('auth-user').value, password: password.value })
      });
      password.value = '';
      render(true);
    } catch (error) { console.error('Connexion impossible :', error); status.textContent = error.message; }
  });
  logout.addEventListener('click', async () => {
    try { await request('logout', { method: 'POST' }); render(false); }
    catch (error) { console.error('Déconnexion impossible :', error); status.textContent = error.message; }
  });
  window.addEventListener('anais-auth-required', () => render(false));
  request('session').then(result => render(result.authenticated)).catch(error => {
    console.error('Vérification de connexion impossible :', error);
    status.textContent = 'Connexion locale indisponible.';
  });
}
