(function () {
  const $ = (id) => document.getElementById(id);
  const globalMsg = $('global-message');
  const notesList = $('notes-list');
  let currentUser = null;
  let allNotes = [];
  let currentWeather = null;
  let cityChart = null;
  let moodChart = null;

  function showGlobal(text, type) {
    globalMsg.textContent = text;
    globalMsg.className = 'form-message show ' + (type || 'error');
    if (type === 'success') setTimeout(() => { if (globalMsg.textContent === text) clearGlobal(); }, 3500);
  }
  function clearGlobal() { globalMsg.textContent = ''; globalMsg.className = 'form-message'; }

  function setLoading(btn, loading) {
    if (!btn) return;
    btn.disabled = loading;
    btn.classList.toggle('loading', loading);
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function fmtDate(iso) {
    try { return new Date(iso).toLocaleString(); } catch { return iso; }
  }

  function todayLabel() {
    return new Date().toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  }

  async function guardAuth() {
    try {
      await WJApi.fetchCsrf();
      const me = await WJApi.getMe();
      if (!me.authenticated) {
        window.location.href = 'index.html#auth';
        return false;
      }
      currentUser = me.user;
      $('user-name').textContent = currentUser.username;
      $('user-avatar').textContent = (currentUser.username || '?').charAt(0).toUpperCase();
      $('welcome-name').textContent = currentUser.username;
      $('heading-date').textContent = todayLabel();
      return true;
    } catch (e) {
      showGlobal('Could not connect to the server. Make sure the backend is running and API URL is configured.', 'error');
      notesList.innerHTML = '<div class="empty-state"><p>Unable to load your dashboard. ' + escapeHtml(e.message) + '</p></div>';
      return false;
    }
  }

  async function loadStats() {
    try {
      const s = await WJApi.getStats();
      $('stat-total').textContent = s.total_notes;
      $('stat-avg').textContent = s.avg_temperature_c !== null ? s.avg_temperature_c + '°C' : '—';
      $('stat-cities').textContent = Object.keys(s.by_city || {}).length;
      const moods = s.by_mood || {};
      let topMood = '—';
      let topCount = -1;
      for (const [k, v] of Object.entries(moods)) { if (v > topCount) { topMood = k; topCount = v; } }
      $('stat-mood').textContent = topMood === 'unspecified' ? '—' : topMood;
      renderCharts(s);
    } catch (e) {
      // non-fatal
    }
  }

  function renderCharts(stats) {
    const cityLabels = Object.keys(stats.by_city || {});
    const cityValues = Object.values(stats.by_city || {});
    const moodLabels = Object.keys(stats.by_mood || {}).map(m => m === 'unspecified' ? 'Unspecified' : m);
    const moodValues = Object.values(stats.by_mood || {});

    const cityEmpty = $('city-chart-empty');
    const moodEmpty = $('mood-chart-empty');
    cityEmpty.style.display = cityLabels.length ? 'none' : 'block';
    moodEmpty.style.display = moodLabels.length ? 'none' : 'block';

    const palette = ['#2563EB','#F59E0B','#10B981','#EF4444','#8B5CF6','#06B6D4','#F97316','#64748B'];

    if (cityChart) cityChart.destroy();
    const cityCtx = $('cityChart').getContext('2d');
    cityChart = new Chart(cityCtx, {
      type: 'bar',
      data: { labels: cityLabels, datasets: [{ label: 'Notes', data: cityValues, backgroundColor: '#3B82F6', borderRadius: 6, maxBarThickness: 48 }] },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: '#EEF2F7' } }, x: { grid: { display: false } } }
      }
    });

    if (moodChart) moodChart.destroy();
    const moodCtx = $('moodChart').getContext('2d');
    moodChart = new Chart(moodCtx, {
      type: 'doughnut',
      data: { labels: moodLabels, datasets: [{ data: moodValues, backgroundColor: palette.slice(0, moodLabels.length), borderWidth: 0 }] },
      options: {
        responsive: true, maintainAspectRatio: false, cutout: '65%',
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, padding: 14 } } }
      }
    });
  }

  function renderNotes(notes) {
    if (!notes.length) {
      notesList.innerHTML = '<div class="empty-state"><div class="empty-icon"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#94A3B8" stroke-width="1.6"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8"/></svg></div><p class="empty-title">No notes yet</p><p>Your saved weather notes will appear here.</p></div>';
      return;
    }
    notesList.innerHTML = notes.map(n => {
      const meta = [n.weather_desc, n.temperature_c !== null && n.temperature_c !== undefined ? (n.temperature_c + '°C') : null, n.wind_kph !== null && n.wind_kph !== undefined ? (n.wind_kph + ' km/h wind') : null].filter(Boolean).join(' · ');
      return '<article class="note-card" data-id="' + n.id + '">' +
        '<div class="note-card-top">' +
          '<div class="note-meta">' +
            '<span class="note-city">' + escapeHtml(n.city) + (n.country ? ', ' + escapeHtml(n.country) : '') + '</span>' +
            (n.mood ? '<span class="note-mood">' + escapeHtml(n.mood) + '</span>' : '') +
          '</div>' +
          '<div class="note-actions">' +
            '<button class="icon-btn edit-note" data-id="' + n.id + '" aria-label="Edit note" title="Edit">' +
              '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z"/></svg>' +
            '</button>' +
            '<button class="icon-btn danger delete-note" data-id="' + n.id + '" aria-label="Delete note" title="Delete">' +
              '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>' +
            '</button>' +
          '</div>' +
        '</div>' +
        (meta ? '<p class="note-weather">' + escapeHtml(meta) + '</p>' : '') +
        '<p class="note-text">' + escapeHtml(n.note) + '</p>' +
        '<p class="note-date">' + escapeHtml(fmtDate(n.created_at)) + (n.updated_at !== n.created_at ? ' · edited' : '') + '</p>' +
      '</article>';
    }).join('');
  }

  async function loadNotes() {
    try {
      const data = await WJApi.listNotes();
      allNotes = data.notes || [];
      applyFilter();
    } catch (e) {
      if (e.status === 401) { window.location.href = 'index.html#auth'; return; }
      notesList.innerHTML = '<div class="empty-state"><p>Could not load notes. ' + escapeHtml(e.message) + '</p></div>';
    }
  }

  function applyFilter() {
    const q = ($('filter-notes').value || '').trim().toLowerCase();
    const filtered = !q ? allNotes : allNotes.filter(n =>
      (n.city || '').toLowerCase().includes(q) ||
      (n.note || '').toLowerCase().includes(q) ||
      (n.mood || '').toLowerCase().includes(q) ||
      (n.weather_desc || '').toLowerCase().includes(q)
    );
    renderNotes(filtered);
  }

  function renderWeather(data) {
    const wrap = $('weather-result');
    const temp = data.temperature_c !== null && data.temperature_c !== undefined ? Math.round(data.temperature_c) + '°C' : 'N/A';
    wrap.innerHTML =
      '<div class="weather-card">' +
        '<div class="weather-card-main">' +
          '<div>' +
            '<p class="weather-city">' + escapeHtml(data.city) + (data.country ? ', ' + escapeHtml(data.country) : '') + '</p>' +
            '<p class="weather-desc">' + escapeHtml(data.weather_desc || '—') + '</p>' +
            '<p class="weather-time">Local time: ' + escapeHtml(data.time || '—') + ' (' + escapeHtml(data.timezone || '') + ')</p>' +
          '</div>' +
          '<div class="weather-temp">' + temp + '</div>' +
        '</div>' +
        '<div class="weather-meta">' +
          '<span class="meta-pill">Humidity: ' + escapeHtml(String(data.humidity ?? '—')) + '%</span>' +
          '<span class="meta-pill">Wind: ' + escapeHtml(String(data.wind_kph ?? '—')) + ' km/h</span>' +
        '</div>' +
      '</div>';
  }

  function setSnapshot(data) {
    currentWeather = data;
    $('note-city').value = data.city || $('note-city').value;
    $('note-country').value = data.country || '';
    $('note-temp').value = data.temperature_c ?? '';
    $('note-desc').value = data.weather_desc || '';
    $('note-wind').value = data.wind_kph ?? '';
    $('snapshot-text').textContent = (data.city || '') + (data.country ? ', ' + data.country : '') + ' · ' +
      (data.temperature_c !== undefined && data.temperature_c !== null ? Math.round(data.temperature_c) + '°C' : 'N/A') + ' · ' + (data.weather_desc || '');
  }

  function clearSnapshot() {
    currentWeather = null;
    $('note-country').value = '';
    $('note-temp').value = '';
    $('note-desc').value = '';
    $('note-wind').value = '';
    $('snapshot-text').textContent = 'Search a city to attach live weather.';
  }

  // Weather search
  $('weather-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    clearGlobal();
    const city = $('city-input').value.trim();
    if (!city) return showGlobal('Please enter a city name.', 'error');
    const btn = $('weather-btn');
    setLoading(btn, true);
    $('weather-result').innerHTML = '<div class="loading-state"><span class="spinner"></span><p>Fetching live weather...</p></div>';
    try {
      const data = await WJApi.getWeather(city);
      renderWeather(data);
      setSnapshot(data);
    } catch (err) {
      $('weather-result').innerHTML = '<div class="empty-state small error-state"><p>' + escapeHtml(err.message) + '</p></div>';
    } finally {
      setLoading(btn, false);
    }
  });

  // Note create
  $('note-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    clearGlobal();
    const btn = $('note-save-btn');
    const payload = {
      city: $('note-city').value.trim(),
      country: $('note-country').value.trim() || null,
      temperature_c: $('note-temp').value === '' ? null : Number($('note-temp').value),
      weather_desc: $('note-desc').value.trim() || null,
      wind_kph: $('note-wind').value === '' ? null : Number($('note-wind').value),
      mood: $('note-mood').value || null,
      note: $('note-text').value.trim(),
    };
    if (!payload.city || !payload.note) return showGlobal('City and note are required.', 'error');
    setLoading(btn, true);
    try {
      await WJApi.createNote(payload);
      $('note-text').value = '';
      $('note-mood').value = '';
      $('note-count').textContent = '0';
      // keep city/snapshot so user can add multiple notes for same city
      showGlobal('Note saved.', 'success');
      await Promise.all([loadNotes(), loadStats()]);
    } catch (err) {
      if (err.status === 401) { window.location.href = 'index.html#auth'; return; }
      showGlobal(err.message || 'Could not save note.', 'error');
    } finally {
      setLoading(btn, false);
    }
  });

  $('note-clear').addEventListener('click', () => {
    $('note-form').reset();
    $('note-count').textContent = '0';
    clearSnapshot();
    clearGlobal();
  });

  $('note-text').addEventListener('input', (e) => { $('note-count').textContent = String(e.target.value.length); });
  $('filter-notes').addEventListener('input', applyFilter);

  // Notes list actions (delegate)
  notesList.addEventListener('click', async (e) => {
    const editBtn = e.target.closest('.edit-note');
    const delBtn = e.target.closest('.delete-note');
    if (editBtn) {
      const id = Number(editBtn.dataset.id);
      const note = allNotes.find(n => n.id === id);
      if (note) openEdit(note);
      return;
    }
    if (delBtn) {
      const id = Number(delBtn.dataset.id);
      if (!confirm('Delete this note? This cannot be undone.')) return;
      try {
        await WJApi.deleteNote(id);
        showGlobal('Note deleted.', 'success');
        await Promise.all([loadNotes(), loadStats()]);
      } catch (err) {
        if (err.status === 401) { window.location.href = 'index.html#auth'; return; }
        showGlobal(err.message || 'Could not delete note.', 'error');
      }
    }
  });

  // Edit modal
  const modal = $('edit-modal');
  function openEdit(note) {
    $('edit-id').value = note.id;
    $('edit-city').value = note.city || '';
    $('edit-mood').value = note.mood || '';
    $('edit-note').value = note.note || '';
    $('edit-message').textContent = '';
    $('edit-message').className = 'form-message';
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
  }
  function closeEdit() {
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
  }
  $('modal-close').addEventListener('click', closeEdit);
  $('edit-cancel').addEventListener('click', closeEdit);
  $('modal-backdrop').addEventListener('click', closeEdit);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeEdit(); });

  $('edit-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = Number($('edit-id').value);
    const payload = {
      city: $('edit-city').value.trim(),
      mood: $('edit-mood').value || null,
      note: $('edit-note').value.trim(),
    };
    const msg = $('edit-message');
    if (!payload.city || !payload.note) {
      msg.textContent = 'City and note are required.'; msg.className = 'form-message show error'; return;
    }
    const btn = $('edit-save-btn');
    setLoading(btn, true);
    try {
      await WJApi.updateNote(id, payload);
      closeEdit();
      showGlobal('Note updated.', 'success');
      await Promise.all([loadNotes(), loadStats()]);
    } catch (err) {
      if (err.status === 401) { window.location.href = 'index.html#auth'; return; }
      msg.textContent = err.message || 'Could not update note.'; msg.className = 'form-message show error';
    } finally {
      setLoading(btn, false);
    }
  });

  // Logout
  $('logout-btn').addEventListener('click', async () => {
    try { await WJApi.logout(); } catch (_) {}
    window.location.href = 'index.html';
  });

  // Init
  (async function init() {
    const ok = await guardAuth();
    if (!ok) return;
    await Promise.all([loadNotes(), loadStats()]);
  })();
})();
