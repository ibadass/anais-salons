// Connexion aux deux comptes autorisés. Active uniquement avec le serveur local (http://127.0.0.1:4177).
export const serverMode = () => location.protocol === 'http:' &&
  ['localhost', '127.0.0.1'].includes(location.hostname) && location.port === '4177';

const $ = id => document.getElementById(id);
const rememberedKey = 'anais-auth-user';
const remembered = () => { try { return localStorage.getItem(rememberedKey); } catch { return null; } };
const forget = () => { try { localStorage.removeItem(rememberedKey); } catch { /* facultatif */ } };

function lock(locked) {
  document.body.classList.toggle('auth-locked', locked);
  const app = document.querySelector('.app');
  if (app) app.inert = locked;
}

// L'application reste masquée tant que la session n'est pas confirmée.
if (serverMode()) lock(true);

async function request(path, options = {}) {
  const response = await fetch(`./api/auth/${path}`, {
    ...options, headers: { 'X-Local-Sync': '1', ...options.headers }, cache: 'no-store'
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || `Erreur HTTP ${response.status}`);
  return body;
}

export function initAuth({ onAuthenticated }) {
  if (!serverMode()) return null;
  const gate = $('auth-gate'), form = $('auth-form'), status = $('auth-status');

  function showGate(message = '') {
    lock(true);
    $('auth-bar').hidden = true;
    gate.hidden = false;
    status.textContent = message;
    $('auth-user').focus();
  }
  function authenticated(user) {
    try { localStorage.setItem(rememberedKey, user); } catch { /* facultatif */ }
    gate.hidden = true;
    lock(false);
    $('auth-name').textContent = user;
    $('auth-bar').hidden = false;
    onAuthenticated(user);
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const password = $('auth-password'), submit = form.querySelector('button[type=submit]');
    submit.disabled = true;
    status.textContent = 'Connexion…';
    try {
      const result = await request('login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: $('auth-user').value, password: password.value })
      });
      password.value = '';
      authenticated(result.user);
    } catch (error) {
      console.error('Connexion impossible :', error);
      status.textContent = error.message;
      password.value = '';
      password.focus();
    } finally { submit.disabled = false; }
  });
  window.addEventListener('anais-auth-required', () => showGate('Ta session a expiré : reconnecte-toi. Tes modifications restent sur cet appareil.'));

  request('session').then(result => {
    if (result.authenticated) authenticated(result.user);
    else showGate();
  }).catch(error => {
    console.error('Vérification de connexion impossible :', error);
    // Hors connexion, une personne déjà connectée sur cet appareil garde l'accès à ses données locales.
    const known = remembered();
    if (known) authenticated(known);
    else showGate('Serveur injoignable. Vérifie que l’application locale est démarrée.');
  });

  return {
    logout: async () => {
      await request('logout', { method: 'POST' });
      forget();
    },
    forget
  };
}
