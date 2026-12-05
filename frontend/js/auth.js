(function () {
  const loginForm = document.getElementById('login-form');
  const registerForm = document.getElementById('register-form');
  const msg = document.getElementById('auth-message');
  const tabs = document.querySelectorAll('.auth-tab');
  const navCta = document.getElementById('nav-cta');
  const heroCta = document.getElementById('hero-cta');

  function showMessage(text, type) {
    msg.textContent = text;
    msg.className = 'form-message show ' + (type || 'error');
  }
  function clearMessage() {
    msg.textContent = '';
    msg.className = 'form-message';
  }
  function setLoading(btn, loading) {
    if (!btn) return;
    btn.disabled = loading;
    btn.classList.toggle('loading', loading);
  }
  function switchTab(tab) {
    tabs.forEach(t => t.classList.toggle('active', t.dataset.tab === tab));
    loginForm.classList.toggle('hidden', tab !== 'login');
    registerForm.classList.toggle('hidden', tab !== 'register');
    clearMessage();
  }

  tabs.forEach(tab => tab.addEventListener('click', () => switchTab(tab.dataset.tab)));

  // If already logged in, go to dashboard
  async function checkSession() {
    try {
      await WJApi.fetchCsrf();
      const me = await WJApi.getMe();
      if (me && me.authenticated) {
        if (navCta) { navCta.textContent = 'Go to dashboard'; navCta.href = 'dashboard.html'; }
        if (heroCta) { heroCta.textContent = 'Open your dashboard'; heroCta.href = 'dashboard.html'; }
      }
    } catch (e) {
      // backend may not be running on landing preview; ignore silently
    }
  }
  checkSession();

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearMessage();
    const btn = document.getElementById('login-btn');
    const identifier = loginForm.identifier.value.trim();
    const password = loginForm.password.value;
    if (!identifier || !password) return showMessage('Please fill in all fields.', 'error');
    setLoading(btn, true);
    try {
      await WJApi.login({ identifier, password });
      showMessage('Signed in. Redirecting...', 'success');
      window.location.href = 'dashboard.html';
    } catch (err) {
      showMessage(err.message || 'Sign in failed.', 'error');
    } finally {
      setLoading(btn, false);
    }
  });

  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearMessage();
    const btn = document.getElementById('register-btn');
    const username = registerForm.username.value.trim();
    const email = registerForm.email.value.trim();
    const password = registerForm.password.value;
    if (!username || !email || !password) return showMessage('Please fill in all fields.', 'error');
    if (password.length < 8) return showMessage('Password must be at least 8 characters.', 'error');
    if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return showMessage('Password must include a letter and a number.', 'error');
    setLoading(btn, true);
    try {
      await WJApi.register({ username, email, password });
      showMessage('Account created. Redirecting...', 'success');
      window.location.href = 'dashboard.html';
    } catch (err) {
      showMessage(err.message || 'Registration failed.', 'error');
    } finally {
      setLoading(btn, false);
    }
  });
})();
