/**
 * MLNTOOL — Smart Student Productivity Suite
 * Pure Vanilla JS with localStorage persistence.
 */

(() => {
  'use strict';

  /* ==================== HELPERS & STORAGE ==================== */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const storage = {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
      } catch {
        return fallback;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch {
        // Ignore quota errors
      }
    }
  };

  let toastTimer = null;
  function showToast(message) {
    const toast = $('#toast');
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 2600);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getTodayKey() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function getYesterdayKey() {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  /* ==================== THEME TOGGLE ==================== */
  const themeToggle = $('#theme-toggle');
  const themeLabel = $('.theme-label', themeToggle);

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    themeLabel.textContent = theme === 'dark' ? 'Light' : 'Dark';
    storage.set('mlntool_theme', theme);
  }

  applyTheme(storage.get('mlntool_theme', 'light'));

  themeToggle.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    applyTheme(current === 'dark' ? 'light' : 'dark');
  });

  /* ==================== TAB NAVIGATION ==================== */
  const navItems = $$('.nav-item');
  const tabPanels = $$('.tab-panel');

  function activateTab(target) {
    const valid = navItems.some((b) => b.dataset.tab === target);
    const tab = valid ? target : 'dashboard';
    navItems.forEach((b) => {
      const isActive = b.dataset.tab === tab;
      b.classList.toggle('active', isActive);
      b.setAttribute('aria-selected', String(isActive));
    });
    tabPanels.forEach((panel) => {
      const isMatch = panel.id === `tab-${tab}`;
      panel.classList.toggle('active', isMatch);
      panel.hidden = !isMatch;
    });
    storage.set('mlntool_active_tab', tab);
    if (tab === 'dashboard' && typeof updateDashboard === 'function') {
      updateDashboard();
    }
  }

  navItems.forEach((btn) => {
    btn.addEventListener('click', () => activateTab(btn.dataset.tab));
  });

  activateTab(storage.get('mlntool_active_tab', 'dashboard'));

  /* ==================== RESET WORKSPACE ==================== */
  $('#reset-workspace-btn').addEventListener('click', () => {
    if (!confirm('Reset the entire MLNTOOL workspace? This will clear all saved tasks, study streak, and citations.')) {
      return;
    }
    ['mlntool_tasks', 'mlntool_streak', 'mlntool_timer_durations', 'mlntool_citations'].forEach((k) => {
      localStorage.removeItem(k);
    });
    window.location.reload();
  });

  /* ==================== 1. STUDY FOCUS HUB ==================== */
  // --- Pomodoro Timer ---
  const RING_CIRCUMFERENCE = 2 * Math.PI * 96; // 603.19
  const progressRing = $('#timer-progress-ring');
  const timerTimeEl = $('#timer-time');
  const timerModeLabel = $('#timer-mode-label');
  const startPauseBtn = $('#timer-start-pause');
  const resetBtn = $('#timer-reset');
  const soundCheckbox = $('#sound-enabled');

  const durInputs = {
    focus: $('#dur-focus'),
    short: $('#dur-short'),
    long: $('#dur-long')
  };

  const MODE_LABELS = {
    focus: 'Focus Session',
    short: 'Short Break',
    long: 'Long Break'
  };

  let timerState = {
    mode: 'focus',
    durations: storage.get('mlntool_timer_durations', { focus: 25, short: 5, long: 15 }),
    remainingSec: 25 * 60,
    totalSec: 25 * 60,
    running: false,
    intervalId: null
  };

  // Sync saved durations to inputs
  Object.keys(durInputs).forEach((k) => {
    durInputs[k].value = timerState.durations[k];
  });
  timerState.remainingSec = timerState.durations.focus * 60;
  timerState.totalSec = timerState.durations.focus * 60;

  function playChime() {
    if (!soundCheckbox.checked) return;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.18); // A5
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.6);
    } catch {
      // AudioContext blocked or unsupported
    }
  }

  function renderTimer() {
    const mins = Math.floor(timerState.remainingSec / 60);
    const secs = timerState.remainingSec % 60;
    timerTimeEl.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    timerModeLabel.textContent = MODE_LABELS[timerState.mode];

    const fraction = timerState.totalSec > 0 ? timerState.remainingSec / timerState.totalSec : 0;
    const offset = RING_CIRCUMFERENCE * (1 - fraction);
    progressRing.style.strokeDashoffset = offset;
    startPauseBtn.textContent = timerState.running ? 'Pause' : 'Start';
  }

  function switchTimerMode(mode) {
    pauseTimer();
    timerState.mode = mode;
    const mins = timerState.durations[mode];
    timerState.totalSec = mins * 60;
    timerState.remainingSec = mins * 60;
    $$('.mode-pill').forEach((p) => p.classList.toggle('active', p.dataset.mode === mode));
    renderTimer();
  }

  function pauseTimer() {
    timerState.running = false;
    clearInterval(timerState.intervalId);
    timerState.intervalId = null;
    renderTimer();
  }

  function startTimer() {
    if (timerState.running) return;
    timerState.running = true;
    renderTimer();
    timerState.intervalId = setInterval(() => {
      if (timerState.remainingSec > 0) {
        timerState.remainingSec -= 1;
        renderTimer();
      } else {
        pauseTimer();
        playChime();
        if (timerState.mode === 'focus') {
          recordFocusCompletion(timerState.durations.focus);
          showToast('Focus session complete! Great job.');
        } else {
          showToast('Break finished! Ready to focus?');
        }
      }
    }, 1000);
  }

  startPauseBtn.addEventListener('click', () => {
    if (timerState.running) pauseTimer();
    else startTimer();
  });

  resetBtn.addEventListener('click', () => {
    switchTimerMode(timerState.mode);
  });

  $$('.mode-pill').forEach((pill) => {
    pill.addEventListener('click', () => switchTimerMode(pill.dataset.mode));
  });

  Object.entries(durInputs).forEach(([mode, input]) => {
    input.addEventListener('change', () => {
      const val = Math.max(1, Math.min(120, parseInt(input.value, 10) || 25));
      input.value = val;
      timerState.durations[mode] = val;
      storage.set('mlntool_timer_durations', timerState.durations);
      if (timerState.mode === mode && !timerState.running) {
        switchTimerMode(mode);
      }
    });
  });

  renderTimer();

  // --- Daily Study Streak ---
  const streakCountEl = $('#streak-count');
  const todayMinutesEl = $('#today-minutes');

  function getStreakData() {
    const data = storage.get('mlntool_streak', {
      streak: 0,
      lastFocusDate: null,
      todayDate: getTodayKey(),
      todayMinutes: 0
    });
    const today = getTodayKey();
    const yesterday = getYesterdayKey();

    if (data.todayDate !== today) {
      data.todayDate = today;
      data.todayMinutes = 0;
    }
    if (data.lastFocusDate && data.lastFocusDate !== today && data.lastFocusDate !== yesterday) {
      data.streak = 0;
    }
    return data;
  }

  function renderStreak() {
    const data = getStreakData();
    streakCountEl.textContent = data.streak;
    todayMinutesEl.textContent = data.todayMinutes;
  }

  function recordFocusCompletion(minutes) {
    const data = getStreakData();
    const today = getTodayKey();
    const yesterday = getYesterdayKey();

    if (data.lastFocusDate !== today) {
      data.streak = data.lastFocusDate === yesterday ? data.streak + 1 : 1;
      data.lastFocusDate = today;
    }
    data.todayMinutes += minutes;
    storage.set('mlntool_streak', data);
    renderStreak();
  }

  renderStreak();

  // --- Assignment & Task List ---
  let tasks = storage.get('mlntool_tasks', []);
  let taskFilter = 'all';

  const taskForm = $('#task-form');
  const taskTitleInput = $('#task-title');
  const taskDueInput = $('#task-due');
  const taskPriorityInput = $('#task-priority');
  const taskListEl = $('#task-list');
  const taskEmptyEl = $('#task-empty');

  function saveTasks() {
    storage.set('mlntool_tasks', tasks);
  }

  function renderTasks() {
    const filtered = tasks.filter((t) => {
      if (taskFilter === 'active') return !t.completed;
      if (taskFilter === 'completed') return t.completed;
      return true;
    });

    taskListEl.innerHTML = '';
    taskEmptyEl.hidden = filtered.length > 0;

    filtered.forEach((task) => {
      const li = document.createElement('li');
      li.className = `task-item${task.completed ? ' completed' : ''}`;
      li.innerHTML = `
        <div class="task-left">
          <input type="checkbox" class="task-checkbox" ${task.completed ? 'checked' : ''} aria-label="Mark task complete" />
          <div class="task-info">
            <span class="task-text">${escapeHtml(task.title)}</span>
            <div class="task-meta">
              <span class="badge badge-${escapeHtml(task.priority)}">${escapeHtml(task.priority)}</span>
              ${task.due ? `<span>Due: ${escapeHtml(task.due)}</span>` : ''}
            </div>
          </div>
        </div>
        <button type="button" class="btn-icon-danger" aria-label="Delete task" title="Delete">&times;</button>
      `;

      $('.task-checkbox', li).addEventListener('change', () => {
        task.completed = !task.completed;
        saveTasks();
        renderTasks();
      });

      $('.btn-icon-danger', li).addEventListener('click', () => {
        tasks = tasks.filter((t) => t.id !== task.id);
        saveTasks();
        renderTasks();
      });

      taskListEl.appendChild(li);
    });
  }

  taskForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const title = taskTitleInput.value.trim();
    if (!title) {
      showToast('Please enter a task title.');
      taskTitleInput.focus();
      return;
    }
    tasks.unshift({
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      title,
      due: taskDueInput.value || '',
      priority: taskPriorityInput.value,
      completed: false
    });
    taskTitleInput.value = '';
    taskDueInput.value = '';
    saveTasks();
    renderTasks();
  });

  $$('.filter-pill').forEach((pill) => {
    pill.addEventListener('click', () => {
      taskFilter = pill.dataset.filter;
      $$('.filter-pill').forEach((p) => p.classList.toggle('active', p.dataset.filter === taskFilter));
      renderTasks();
    });
  });

  $('#clear-tasks-btn').addEventListener('click', () => {
    if (!confirm('Start a new session? This will clear all tasks and reset the current timer.')) {
      return;
    }
    tasks = [];
    saveTasks();
    renderTasks();
    switchTimerMode(timerState.mode);
    showToast('New study session started!');
  });

  renderTasks();

  /* ==================== 2. AUTO-GENERATE REFERENCING & CITATION HELPER ==================== */
  let citStyle = 'harvard';
  let citSource = 'website';
  let savedCitations = storage.get('mlntool_citations', []);

  const citStyleSelect = $('#cit-style-select');
  const autofetchInput = $('#cit-autofetch-input');
  const autofetchBtn = $('#cit-autofetch-btn');
  const autofetchStatus = $('#cit-autofetch-status');

  const citInputs = {
    authors: $('#cit-authors'),
    year: $('#cit-year'),
    title: $('#cit-title'),
    container: $('#cit-container'),
    volume: $('#cit-volume'),
    issue: $('#cit-issue'),
    pages: $('#cit-pages'),
    url: $('#cit-url'),
    access: $('#cit-access')
  };

  const groupJournalMeta = $('#group-journal-meta');
  const groupUrlAccess = $('#group-url-access');
  const groupAccessDate = $('#group-access-date');
  const labelContainer = $('#label-container');
  const labelUrl = $('#label-url');
  const citationPreview = $('#citation-preview');
  const intextWrap = $('#intext-preview-wrap');
  const intextPreview = $('#intext-preview');
  const savedCitationsList = $('#saved-citations-list');
  const citationsEmpty = $('#citations-empty');

  function setAutofetchStatus(type, msg) {
    autofetchStatus.className = `autofetch-status ${type}`;
    autofetchStatus.textContent = msg;
    autofetchStatus.hidden = false;
  }

  function setSourceType(source) {
    citSource = source;
    $$('.source-btn').forEach((b) => b.classList.toggle('active', b.dataset.source === citSource));
    updateCitationFormFields();
  }

  function updateCitationFormFields() {
    if (citSource === 'website') {
      labelContainer.textContent = 'Website / Organization Name';
      citInputs.container.placeholder = 'University Study Portal';
      groupJournalMeta.hidden = true;
      groupUrlAccess.hidden = false;
      groupAccessDate.hidden = false;
      labelUrl.textContent = 'URL';
    } else if (citSource === 'book') {
      labelContainer.textContent = 'Publisher';
      citInputs.container.placeholder = 'Oxford University Press';
      groupJournalMeta.hidden = true;
      groupUrlAccess.hidden = true;
    } else if (citSource === 'journal') {
      labelContainer.textContent = 'Journal Name';
      citInputs.container.placeholder = 'Journal of Higher Education';
      groupJournalMeta.hidden = false;
      groupUrlAccess.hidden = false;
      groupAccessDate.hidden = true;
      labelUrl.textContent = 'DOI or URL (optional)';
    }
    renderCitationPreview();
  }

  function buildCitationData() {
    const authors = escapeHtml(citInputs.authors.value.trim());
    const year = escapeHtml(citInputs.year.value.trim()) || 'n.d.';
    const title = escapeHtml(citInputs.title.value.trim());
    const container = escapeHtml(citInputs.container.value.trim());
    const volume = escapeHtml(citInputs.volume.value.trim());
    const issue = escapeHtml(citInputs.issue.value.trim());
    const pages = escapeHtml(citInputs.pages.value.trim());
    const url = escapeHtml(citInputs.url.value.trim());
    const access = escapeHtml(citInputs.access.value.trim());

    if (!authors && !title) return { html: '', intext: '' };

    const auth = authors || 'Anon.';
    const ttl = title || 'Untitled';
    const cont = container || (citSource === 'book' ? 'Publisher' : citSource === 'journal' ? 'Journal' : '');
    const firstSurname = auth.split(',')[0].split('&')[0].trim();

    let html = '';
    let intext = '';

    switch (citStyle) {
      case 'harvard': {
        intext = `(${firstSurname}, ${year})`;
        if (citSource === 'website') {
          const site = cont ? `${cont}. ` : '';
          const urlPart = url ? `Available at: ${url}` : '';
          const accPart = access ? ` (Accessed: ${access}).` : (url ? '.' : '');
          html = `${auth} (${year}) <em>${ttl}</em>. ${site}${urlPart}${accPart}`.trim();
        } else if (citSource === 'book') {
          html = `${auth} (${year}) <em>${ttl}</em>. ${cont}.`.trim();
        } else {
          const volIss = volume ? `${volume}${issue ? `(${issue})` : ''}` : '';
          const pp = pages ? `, pp. ${pages}` : '';
          const doi = url ? ` Available at: ${url}.` : '.';
          html = `${auth} (${year}) '${ttl}', <em>${cont}</em>${volIss ? `, ${volIss}` : ''}${pp}${doi}`.trim();
        }
        break;
      }
      case 'apa': {
        intext = `(${firstSurname}, ${year})`;
        if (citSource === 'website') {
          html = `${auth} (${year}). <em>${ttl}</em>. ${cont ? `${cont}. ` : ''}${url}`.trim();
        } else if (citSource === 'book') {
          html = `${auth} (${year}). <em>${ttl}</em>. ${cont}.`.trim();
        } else {
          const volIss = volume ? `<em>${volume}</em>${issue ? `(${issue})` : ''}` : '';
          const pp = pages ? `, ${pages}` : '';
          html = `${auth} (${year}). ${ttl}. <em>${cont}</em>${volIss ? `, ${volIss}` : ''}${pp}.${url ? ` ${url}` : ''}`.trim();
        }
        break;
      }
      case 'mla': {
        intext = `(${firstSurname}${pages ? ` ${pages}` : ''})`;
        if (citSource === 'website') {
          html = `${auth}. "${ttl}." <em>${cont || 'Web'}</em>, ${year}${url ? `, ${url}` : ''}.`.trim();
        } else if (citSource === 'book') {
          html = `${auth}. <em>${ttl}</em>. ${cont}, ${year}.`.trim();
        } else {
          const volIss = volume ? `, vol. ${volume}${issue ? `, no. ${issue}` : ''}` : '';
          const pp = pages ? `, pp. ${pages}` : '';
          html = `${auth}. "${ttl}." <em>${cont}</em>${volIss}, ${year}${pp}.`.trim();
        }
        break;
      }
      case 'chicago': {
        intext = `(${firstSurname} ${year})`;
        if (citSource === 'website') {
          html = `${auth}. ${year}. "${ttl}." ${cont ? `${cont}. ` : ''}${url}.`.trim();
        } else if (citSource === 'book') {
          html = `${auth}. ${year}. <em>${ttl}</em>. ${cont}.`.trim();
        } else {
          const volIss = volume ? ` ${volume}${issue ? ` (${issue})` : ''}` : '';
          const pp = pages ? `: ${pages}` : '';
          html = `${auth}. ${year}. "${ttl}." <em>${cont}</em>${volIss}${pp}.${url ? ` ${url}.` : ''}`.trim();
        }
        break;
      }
      case 'ieee': {
        intext = '[1]';
        if (citSource === 'website') {
          html = `[1] ${auth}, "${ttl}," <em>${cont || 'Online'}</em>, ${year}.${url ? ` [Online]. Available: ${url}` : ''}`.trim();
        } else if (citSource === 'book') {
          html = `[1] ${auth}, <em>${ttl}</em>. ${cont}, ${year}.`.trim();
        } else {
          const volIss = volume ? `, vol. ${volume}${issue ? `, no. ${issue}` : ''}` : '';
          const pp = pages ? `, pp. ${pages}` : '';
          html = `[1] ${auth}, "${ttl}," <em>${cont}</em>${volIss}${pp}, ${year}.`.trim();
        }
        break;
      }
      case 'vancouver': {
        intext = '(1)';
        if (citSource === 'website') {
          html = `1. ${auth}. ${ttl} [Internet]. ${cont ? `${cont}; ` : ''}${year}${access ? ` [cited ${access}]` : ''}.${url ? ` Available from: ${url}` : ''}`.trim();
        } else if (citSource === 'book') {
          html = `1. ${auth}. ${ttl}. ${cont}; ${year}.`.trim();
        } else {
          const volIss = volume ? `${volume}${issue ? `(${issue})` : ''}` : '';
          const pp = pages ? `:${pages}` : '';
          html = `1. ${auth}. ${ttl}. ${cont}. ${year};${volIss}${pp}.`.trim();
        }
        break;
      }
    }

    return { html, intext };
  }

  function renderCitationPreview() {
    const { html, intext } = buildCitationData();
    if (!html) {
      citationPreview.innerHTML = '<span class="placeholder-text">Start typing or paste a link above to see your formatted citation...</span>';
      intextWrap.hidden = true;
    } else {
      citationPreview.innerHTML = html;
      intextPreview.textContent = intext;
      intextWrap.hidden = false;
    }
  }

  // --- Paste-Any-Link Auto-Generator ---
  async function handleAutofetch() {
    const raw = autofetchInput.value.trim();
    if (!raw) {
      showToast('Paste a URL, DOI, or ISBN first.');
      return;
    }

    autofetchBtn.disabled = true;
    autofetchBtn.textContent = 'Fetching...';

    try {
      // 1. Check for DOI
      const doiMatch = raw.match(/10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+/i);
      if (doiMatch) {
        const doi = doiMatch[0].replace(/[.,;]+$/, '');
        const res = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`);
        if (res.ok) {
          const json = await res.json();
          const work = json.message;
          setSourceType('journal');
          const authors = (work.author || [])
            .map((a) => `${a.family || ''}${a.given ? `, ${a.given[0]}.` : ''}`.trim())
            .filter(Boolean)
            .join(' & ');
          citInputs.authors.value = authors;
          citInputs.year.value = work.published?.['date-parts']?.[0]?.[0] || '';
          citInputs.title.value = (work.title && work.title[0]) || '';
          citInputs.container.value = (work['container-title'] && work['container-title'][0]) || '';
          citInputs.volume.value = work.volume || '';
          citInputs.issue.value = work.issue || '';
          citInputs.pages.value = work.page || '';
          citInputs.url.value = `https://doi.org/${doi}`;
          renderCitationPreview();
          setAutofetchStatus('success', 'Auto-filled from Crossref DOI API');
          return;
        }
      }

      // 2. Check for ISBN (10 or 13 digits)
      const cleanedIsbn = raw.replace(/[-\s]/g, '');
      const isbnMatch = cleanedIsbn.match(/(?:97[89])?\d{9}[\dXx]/);
      if (isbnMatch && (!raw.startsWith('http') || raw.includes('openlibrary') || raw.includes('books.google'))) {
        const isbn = isbnMatch[0];
        const res = await fetch(`https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`);
        if (res.ok) {
          const json = await res.json();
          const book = json[`ISBN:${isbn}`];
          if (book) {
            setSourceType('book');
            citInputs.authors.value = (book.authors || []).map((a) => a.name).join(' & ');
            citInputs.year.value = (book.publish_date || '').match(/\d{4}/)?.[0] || '';
            citInputs.title.value = book.title || '';
            citInputs.container.value = (book.publishers && book.publishers[0]?.name) || '';
            renderCitationPreview();
            setAutofetchStatus('success', 'Auto-filled from OpenLibrary ISBN API');
            return;
          }
        }
      }

      // 3. Fallback: Parse standard Web URL gracefully
      if (/^https?:\/\//i.test(raw) || raw.includes('.')) {
        const urlObj = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
        setSourceType('website');
        const host = urlObj.hostname.replace(/^www\./, '');
        const pathTitle = urlObj.pathname
          .split('/')
          .filter(Boolean)
          .pop()
          ?.replace(/[-_]/g, ' ')
          .replace(/\.[a-z0-9]+$/i, '') || host;

        citInputs.authors.value = host.split('.')[0].charAt(0).toUpperCase() + host.split('.')[0].slice(1);
        citInputs.year.value = String(new Date().getFullYear());
        citInputs.title.value = pathTitle.charAt(0).toUpperCase() + pathTitle.slice(1);
        citInputs.container.value = host;
        citInputs.url.value = urlObj.href;
        citInputs.access.value = getTodayKey();
        renderCitationPreview();
        setAutofetchStatus('partial', 'Partial auto-fill — review fields');
        return;
      }

      setAutofetchStatus('partial', 'Could not detect link/DOI/ISBN — please enter manually');
    } catch {
      setAutofetchStatus('partial', 'Partial auto-fill — review fields');
    } finally {
      autofetchBtn.disabled = false;
      autofetchBtn.textContent = 'Auto-Generate';
    }
  }

  autofetchBtn.addEventListener('click', handleAutofetch);

  function renderSavedCitations() {
    savedCitationsList.innerHTML = '';
    citationsEmpty.hidden = savedCitations.length > 0;

    savedCitations.forEach((cit) => {
      const li = document.createElement('li');
      li.className = 'saved-citation-item';
      li.innerHTML = `
        <div class="saved-cit-text">${cit.html}</div>
        <button type="button" class="btn-icon-danger" aria-label="Delete citation" title="Delete">&times;</button>
      `;
      $('.btn-icon-danger', li).addEventListener('click', () => {
        savedCitations = savedCitations.filter((c) => c.id !== cit.id);
        storage.set('mlntool_citations', savedCitations);
        renderSavedCitations();
      });
      savedCitationsList.appendChild(li);
    });
  }

  citStyleSelect.addEventListener('change', () => {
    citStyle = citStyleSelect.value;
    renderCitationPreview();
  });

  $$('.source-btn').forEach((btn) => {
    btn.addEventListener('click', () => setSourceType(btn.dataset.source));
  });

  Object.values(citInputs).forEach((input) => {
    input.addEventListener('input', renderCitationPreview);
  });

  $('#clear-citation-form-btn').addEventListener('click', () => {
    autofetchInput.value = '';
    autofetchStatus.hidden = true;
    Object.values(citInputs).forEach((inp) => { inp.value = ''; });
    renderCitationPreview();
    showToast('Citation form cleared.');
  });

  $('#copy-citation-btn').addEventListener('click', async () => {
    const { html } = buildCitationData();
    if (!html) {
      showToast('Enter citation details first.');
      return;
    }
    try {
      await navigator.clipboard.writeText(citationPreview.textContent);
      showToast('Citation copied to clipboard!');
    } catch {
      showToast('Copy failed — please select and copy manually.');
    }
  });

  $('#save-citation-btn').addEventListener('click', () => {
    const { html } = buildCitationData();
    if (!html) {
      showToast('Enter citation details before saving.');
      return;
    }
    savedCitations.unshift({
      id: Date.now().toString(36),
      html,
      plain: citationPreview.textContent
    });
    storage.set('mlntool_citations', savedCitations);
    renderSavedCitations();
    showToast('Saved to Bibliography!');
  });

  $('#copy-all-citations-btn').addEventListener('click', async () => {
    if (savedCitations.length === 0) {
      showToast('Bibliography is empty.');
      return;
    }
    const allText = savedCitations.map((c) => c.plain).join('\n\n');
    try {
      await navigator.clipboard.writeText(allText);
      showToast('All references copied to clipboard!');
    } catch {
      showToast('Copy failed — please copy manually.');
    }
  });

  $('#clear-citations-btn').addEventListener('click', () => {
    if (savedCitations.length === 0) return;
    if (!confirm('Clear all saved references from your Bibliography?')) return;
    savedCitations = [];
    storage.set('mlntool_citations', savedCitations);
    renderSavedCitations();
    showToast('Bibliography cleared.');
  });

  updateCitationFormFields();
  renderSavedCitations();

  /* ==================== 4. ESSENTIAL STUDENT FILE & STUDY TOOLS ==================== */
  // Sub-tab navigation
  $$('.subtab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.subtab;
      $$('.subtab-btn').forEach((b) => b.classList.toggle('active', b.dataset.subtab === target));
      $$('.subtab-panel').forEach((p) => {
        const match = p.id === `subtab-${target}`;
        p.classList.toggle('active', match);
        p.hidden = !match;
      });
    });
  });

  // --- 4A. Word (.docx) / Text to PDF ---
  const docxFileInput = $('#docx-file-input');
  const docxTextPreview = $('#docx-text-preview');
  const exportPdfBtn = $('#export-pdf-btn');

  docxFileInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.docx')) {
      showToast('Please select a valid .docx file.');
      docxFileInput.value = '';
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      showToast('File too large (max 10 MB).');
      docxFileInput.value = '';
      return;
    }
    if (typeof window.mammoth === 'undefined') {
      showToast('Document parser library failed to load. Check your connection.');
      return;
    }
    try {
      const arrayBuffer = await file.arrayBuffer();
      const result = await window.mammoth.extractRawText({ arrayBuffer });
      docxTextPreview.value = result.value.trim();
      showToast('Word document loaded!');
    } catch {
      showToast('Could not read .docx file.');
    }
  });

  exportPdfBtn.addEventListener('click', () => {
    const text = docxTextPreview.value.trim();
    if (!text) {
      showToast('Enter or upload text before exporting to PDF.');
      return;
    }
    if (!window.jspdf?.jsPDF) {
      showToast('PDF library failed to load. Check your connection.');
      return;
    }
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const margin = 48;
    const maxWidth = doc.internal.pageSize.getWidth() - margin * 2;
    const pageHeight = doc.internal.pageSize.getHeight();
    const lines = doc.splitTextToSize(text, maxWidth);

    let y = margin;
    doc.setFontSize(11);
    lines.forEach((line) => {
      if (y > pageHeight - margin) {
        doc.addPage();
        y = margin;
      }
      doc.text(line, margin, y);
      y += 16;
    });

    doc.save('mlntool-document.pdf');
    showToast('PDF downloaded!');
  });

  $('#clear-docx-btn').addEventListener('click', () => {
    docxFileInput.value = '';
    docxTextPreview.value = '';
    showToast('Cleared Word/Text to PDF tool.');
  });

  // --- 4B. PDF to Slides (.pptx) & Text Extractor ---
  const pdfFileInput = $('#pdf-file-input');
  const exportPptxBtn = $('#export-pptx-btn');
  const pdfProgress = $('#pdf-progress');
  const pdfExtractedText = $('#pdf-extracted-text');
  let extractedPdfPages = [];

  pdfFileInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      showToast('Please select a valid .pdf file.');
      pdfFileInput.value = '';
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      showToast('PDF too large (max 15 MB).');
      pdfFileInput.value = '';
      return;
    }
    if (typeof window.pdfjsLib === 'undefined') {
      showToast('PDF.js library failed to load. Check your connection.');
      return;
    }

    window.pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';

    extractedPdfPages = [];
    exportPptxBtn.disabled = true;
    pdfProgress.hidden = false;
    pdfProgress.textContent = 'Reading PDF pages...';

    try {
      const arrayBuffer = await file.arrayBuffer();
      const pdf = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      const allText = [];

      for (let i = 1; i <= pdf.numPages; i++) {
        pdfProgress.textContent = `Extracting page ${i} of ${pdf.numPages}...`;
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        const pageText = content.items.map((item) => item.str).join(' ').replace(/\s+/g, ' ').trim();
        extractedPdfPages.push({ pageNum: i, text: pageText });
        allText.push(`--- Page ${i} ---\n${pageText}`);
      }

      pdfExtractedText.value = allText.join('\n\n');
      exportPptxBtn.disabled = extractedPdfPages.length === 0;
      pdfProgress.textContent = `Extracted ${pdf.numPages} page(s). Ready to export slides.`;
    } catch {
      pdfProgress.hidden = true;
      showToast('Failed to extract PDF. It may be encrypted or corrupted.');
    }
  });

  exportPptxBtn.addEventListener('click', async () => {
    if (extractedPdfPages.length === 0) return;
    if (typeof window.PptxGenJS === 'undefined') {
      showToast('PptxGenJS library failed to load. Check your connection.');
      return;
    }

    const pptx = new window.PptxGenJS();
    pptx.layout = 'LAYOUT_16x9';

    extractedPdfPages.forEach(({ pageNum, text }) => {
      const slide = pptx.addSlide();
      slide.addText(`Slide ${pageNum}`, {
        x: 0.6, y: 0.4, w: 8.8, h: 0.5,
        fontSize: 22, bold: true, color: '4F46E5'
      });
      slide.addText(text || '(No selectable text on this page)', {
        x: 0.6, y: 1.1, w: 8.8, h: 4.1,
        fontSize: 13, color: '1F2937', valign: 'top'
      });
    });

    await pptx.writeFile({ fileName: 'mlntool-slides.pptx' });
    showToast('PowerPoint (.pptx) downloaded!');
  });

  $('#clear-pdf-btn').addEventListener('click', () => {
    pdfFileInput.value = '';
    pdfExtractedText.value = '';
    extractedPdfPages = [];
    exportPptxBtn.disabled = true;
    pdfProgress.hidden = true;
    showToast('Cleared PDF to Slides tool.');
  });

  // --- 4C. Word Count, Reading Time & Study Summary Helper ---
  const summaryInput = $('#summary-input');
  const wcWords = $('#wc-words');
  const wcChars = $('#wc-chars');
  const wcRead = $('#wc-read');
  const wcSpeak = $('#wc-speak');
  const generateSummaryBtn = $('#generate-summary-btn');
  const summaryOutputBox = $('#summary-output-box');
  const summaryBullets = $('#summary-bullets');

  summaryInput.addEventListener('input', () => {
    const text = summaryInput.value;
    const trimmed = text.trim();
    const words = trimmed ? trimmed.split(/\s+/).length : 0;
    wcWords.textContent = words;
    wcChars.textContent = text.length;
    wcRead.textContent = `${Math.max(0, Math.ceil(words / 200))} min`;
    wcSpeak.textContent = `${Math.max(0, Math.ceil(words / 130))} min`;
  });

  generateSummaryBtn.addEventListener('click', () => {
    const text = summaryInput.value.trim();
    if (!text) {
      showToast('Paste some text first to extract key points.');
      return;
    }
    const sentences = text
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 25);

    if (sentences.length === 0) {
      showToast('Add a few complete sentences to generate revision points.');
      return;
    }

    const step = Math.max(1, Math.floor(sentences.length / 5));
    const picks = [];
    for (let i = 0; i < sentences.length && picks.length < 5; i += step) {
      picks.push(sentences[i]);
    }

    summaryBullets.innerHTML = picks.map((s) => `<li>${escapeHtml(s)}</li>`).join('');
    summaryOutputBox.hidden = false;
  });

  $('#clear-summary-btn').addEventListener('click', () => {
    summaryInput.value = '';
    wcWords.textContent = '0';
    wcChars.textContent = '0';
    wcRead.textContent = '0 min';
    wcSpeak.textContent = '0 min';
    summaryBullets.innerHTML = '';
    summaryOutputBox.hidden = true;
    showToast('Cleared Word Count & Summary tool.');
  });

  /* ==================== 4. STUDY BREAK MINI-GAMES ==================== */
  let gameScores = storage.get('mlntool_game_scores', { memBest: null, mathBest: 0, typeBest: 0 });

  function saveGameScores() {
    storage.set('mlntool_game_scores', gameScores);
  }

  $$('[data-gametab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.gametab;
      $$('[data-gametab]').forEach((b) => b.classList.toggle('active', b.dataset.gametab === target));
      $$('.gametab-panel').forEach((p) => {
        const match = p.id === `gametab-${target}`;
        p.classList.toggle('active', match);
        p.hidden = !match;
      });
    });
  });

  $('#reset-highscores-btn').addEventListener('click', () => {
    if (!confirm('Reset all mini-game high scores?')) return;
    gameScores = { memBest: null, mathBest: 0 };
    saveGameScores();
    $('#mem-best').textContent = '—';
    $('#math-best').textContent = '0';
    showToast('High scores reset.');
  });

  // --- 4A. Memory Match ---
  const MEM_ICONS = ['📚', '🎓', '💡', '⏱️', '📝', '🔬', '💻', '🧠'];
  const memGrid = $('#mem-grid');
  const memMovesEl = $('#mem-moves');
  const memTimeEl = $('#mem-time');
  const memBestEl = $('#mem-best');
  let memState = { flipped: [], matched: 0, moves: 0, sec: 0, timer: null, locked: false };

  function initMemoryGame() {
    clearInterval(memState.timer);
    memState = { flipped: [], matched: 0, moves: 0, sec: 0, timer: null, locked: false };
    memMovesEl.textContent = '0';
    memTimeEl.textContent = '0s';
    memBestEl.textContent = gameScores.memBest ? `${gameScores.memBest} moves` : '—';

    const deck = [...MEM_ICONS, ...MEM_ICONS].sort(() => Math.random() - 0.5);
    memGrid.innerHTML = '';
    deck.forEach((icon) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mem-card';
      btn.dataset.icon = icon;
      btn.textContent = '?';
      btn.addEventListener('click', () => handleMemFlip(btn));
      memGrid.appendChild(btn);
    });
  }

  function handleMemFlip(card) {
    if (memState.locked || card.classList.contains('flipped') || card.classList.contains('matched')) return;
    if (!memState.timer) {
      memState.timer = setInterval(() => {
        memState.sec += 1;
        memTimeEl.textContent = `${memState.sec}s`;
      }, 1000);
    }

    card.classList.add('flipped');
    card.textContent = card.dataset.icon;
    memState.flipped.push(card);

    if (memState.flipped.length === 2) {
      memState.moves += 1;
      memMovesEl.textContent = memState.moves;
      const [a, b] = memState.flipped;
      if (a.dataset.icon === b.dataset.icon) {
        a.classList.add('matched');
        b.classList.add('matched');
        memState.flipped = [];
        memState.matched += 2;
        if (memState.matched === 16) {
          clearInterval(memState.timer);
          if (!gameScores.memBest || memState.moves < gameScores.memBest) {
            gameScores.memBest = memState.moves;
            saveGameScores();
            memBestEl.textContent = `${memState.moves} moves`;
          }
          showToast(`Memory Match complete in ${memState.moves} moves!`);
        }
      } else {
        memState.locked = true;
        setTimeout(() => {
          a.classList.remove('flipped');
          b.classList.remove('flipped');
          a.textContent = '?';
          b.textContent = '?';
          memState.flipped = [];
          memState.locked = false;
        }, 650);
      }
    }
  }

  $('#mem-restart-btn').addEventListener('click', initMemoryGame);
  initMemoryGame();

  // --- 4B. Quick Math Sprint ---
  const mathTimeEl = $('#math-time');
  const mathScoreEl = $('#math-score');
  const mathStreakEl = $('#math-streak');
  const mathBestEl = $('#math-best');
  const mathQuestionEl = $('#math-question');
  const mathAnswerInput = $('#math-answer');
  const mathSubmitBtn = $('#math-submit-btn');
  let mathState = { score: 0, streak: 0, sec: 30, timer: null, answer: 0 };

  mathBestEl.textContent = gameScores.mathBest;

  function nextMathQuestion() {
    const ops = ['+', '-', '×'];
    const op = ops[Math.floor(Math.random() * ops.length)];
    let a = Math.floor(Math.random() * 20) + 2;
    let b = Math.floor(Math.random() * 15) + 2;
    if (op === '-' && b > a) [a, b] = [b, a];
    mathState.answer = op === '+' ? a + b : op === '-' ? a - b : a * b;
    mathQuestionEl.textContent = `${a} ${op} ${b} = ?`;
  }

  $('#math-start-btn').addEventListener('click', () => {
    clearInterval(mathState.timer);
    mathState = { score: 0, streak: 0, sec: 30, timer: null, answer: 0 };
    mathScoreEl.textContent = '0';
    mathStreakEl.textContent = '0';
    mathTimeEl.textContent = '30s';
    mathAnswerInput.disabled = false;
    mathSubmitBtn.disabled = false;
    mathAnswerInput.value = '';
    nextMathQuestion();
    mathAnswerInput.focus();

    mathState.timer = setInterval(() => {
      mathState.sec -= 1;
      mathTimeEl.textContent = `${mathState.sec}s`;
      if (mathState.sec <= 0) {
        clearInterval(mathState.timer);
        mathAnswerInput.disabled = true;
        mathSubmitBtn.disabled = true;
        mathQuestionEl.textContent = `Time's up! Score: ${mathState.score}`;
        if (mathState.score > gameScores.mathBest) {
          gameScores.mathBest = mathState.score;
          saveGameScores();
          mathBestEl.textContent = mathState.score;
        }
      }
    }, 1000);
  });

  $('#math-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const val = parseInt(mathAnswerInput.value, 10);
    if (Number.isNaN(val)) return;
    if (val === mathState.answer) {
      mathState.score += 1;
      mathState.streak += 1;
    } else {
      mathState.streak = 0;
    }
    mathScoreEl.textContent = mathState.score;
    mathStreakEl.textContent = mathState.streak;
    mathAnswerInput.value = '';
    nextMathQuestion();
  });

  /* ==================== 5. IT & DEVELOPER QUICK UTILITIES ==================== */
  $$('[data-ittab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.ittab;
      $$('[data-ittab]').forEach((b) => b.classList.toggle('active', b.dataset.ittab === target));
      $$('.ittab-panel').forEach((p) => {
        const match = p.id === `ittab-${target}`;
        p.classList.toggle('active', match);
        p.hidden = !match;
      });
    });
  });

  // --- 5A. JSON Formatter & Validator ---
  const jsonInput = $('#json-input');
  const jsonStatus = $('#json-status');

  function formatJson(indent) {
    const raw = jsonInput.value.trim();
    if (!raw) {
      showToast('Paste JSON first.');
      return;
    }
    try {
      const parsed = JSON.parse(raw);
      jsonInput.value = JSON.stringify(parsed, null, indent);
      jsonStatus.className = 'autofetch-status success';
      jsonStatus.textContent = 'Valid JSON';
      jsonStatus.hidden = false;
    } catch (err) {
      jsonStatus.className = 'autofetch-status partial';
      jsonStatus.textContent = `Invalid JSON: ${err.message}`;
      jsonStatus.hidden = false;
    }
  }

  $('#json-pretty-btn').addEventListener('click', () => formatJson(2));
  $('#json-minify-btn').addEventListener('click', () => formatJson(0));
  $('#json-copy-btn').addEventListener('click', async () => {
    if (!jsonInput.value.trim()) return;
    await navigator.clipboard.writeText(jsonInput.value);
    showToast('JSON copied!');
  });
  $('#json-clear-btn').addEventListener('click', () => {
    jsonInput.value = '';
    jsonStatus.hidden = true;
    showToast('JSON cleared.');
  });

  // --- 5B. Base64 & URL Encoder / Decoder ---
  const encInput = $('#enc-input');
  const encOutput = $('#enc-output');

  $('#b64-enc-btn').addEventListener('click', () => {
    try {
      const bytes = new TextEncoder().encode(encInput.value);
      const bin = Array.from(bytes, (b) => String.fromCharCode(b)).join('');
      encOutput.value = btoa(bin);
    } catch {
      showToast('Could not Base64-encode input.');
    }
  });

  $('#b64-dec-btn').addEventListener('click', () => {
    try {
      const bin = atob(encInput.value.trim());
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      encOutput.value = new TextDecoder().decode(bytes);
    } catch {
      showToast('Invalid Base64 string.');
    }
  });

  $('#url-enc-btn').addEventListener('click', () => {
    encOutput.value = encodeURIComponent(encInput.value);
  });

  $('#url-dec-btn').addEventListener('click', () => {
    try {
      encOutput.value = decodeURIComponent(encInput.value);
    } catch {
      showToast('Invalid URL-encoded string.');
    }
  });

  $('#enc-copy-btn').addEventListener('click', async () => {
    if (!encOutput.value) return;
    await navigator.clipboard.writeText(encOutput.value);
    showToast('Output copied!');
  });

  $('#enc-clear-btn').addEventListener('click', () => {
    encInput.value = '';
    encOutput.value = '';
    showToast('Cleared.');
  });

  // --- 5C. Big-O & Data Structures Cheat Sheet ---
  const BIGO_DATA = [
    { name: 'Array (Access / Search)', avg: 'O(1) / O(n)', worst: 'O(1) / O(n)', space: 'O(n)' },
    { name: 'Linked List (Insert / Search)', avg: 'O(1) / O(n)', worst: 'O(1) / O(n)', space: 'O(n)' },
    { name: 'Stack / Queue (Push / Pop)', avg: 'O(1)', worst: 'O(1)', space: 'O(n)' },
    { name: 'Hash Map (Lookup / Insert)', avg: 'O(1)', worst: 'O(n)', space: 'O(n)' },
    { name: 'Binary Search (Sorted Array)', avg: 'O(log n)', worst: 'O(log n)', space: 'O(1)' },
    { name: 'Binary Search Tree (Search)', avg: 'O(log n)', worst: 'O(n)', space: 'O(n)' },
    { name: 'Merge Sort', avg: 'O(n log n)', worst: 'O(n log n)', space: 'O(n)' },
    { name: 'Quick Sort', avg: 'O(n log n)', worst: 'O(n²)', space: 'O(log n)' },
    { name: 'Bubble / Insertion Sort', avg: 'O(n²)', worst: 'O(n²)', space: 'O(1)' }
  ];

  const bigoSearch = $('#bigo-search');
  const bigoTbody = $('#bigo-tbody');

  function renderBigO(filter = '') {
    const q = filter.trim().toLowerCase();
    const rows = BIGO_DATA.filter((r) => r.name.toLowerCase().includes(q));
    bigoTbody.innerHTML = rows
      .map((r) => `
        <tr>
          <td><strong>${escapeHtml(r.name)}</strong></td>
          <td><code>${escapeHtml(r.avg)}</code></td>
          <td><code>${escapeHtml(r.worst)}</code></td>
          <td><code>${escapeHtml(r.space)}</code></td>
        </tr>
      `)
      .join('');
  }

  bigoSearch.addEventListener('input', () => renderBigO(bigoSearch.value));
  $('#bigo-reset-btn').addEventListener('click', () => {
    bigoSearch.value = '';
    renderBigO('');
  });

  renderBigO();

  /* ==================== 0. DASHBOARD OVERVIEW & SAMPLE DATA ==================== */
  function updateDashboard() {
    const streakData = getStreakData();
    $('#dash-streak').textContent = streakData.streak;
    $('#dash-minutes').textContent = streakData.todayMinutes;
    $('#dash-tasks').textContent = tasks.filter((t) => !t.completed).length;
    $('#dash-citations').textContent = savedCitations.length;
  }

  $$('.dash-jump').forEach((btn) => {
    btn.addEventListener('click', () => activateTab(btn.dataset.jump));
  });

  $('#load-sample-btn')?.addEventListener('click', () => {
    if (tasks.length === 0) {
      tasks = [
        { id: 's1', title: 'Complete Data Structures Lab 3', due: getTodayKey(), priority: 'high', completed: false },
        { id: 's2', title: 'Read Chapter 4: Database Normalization', due: '', priority: 'medium', completed: false }
      ];
      saveTasks();
      renderTasks();
    }
    if (savedCitations.length === 0) {
      savedCitations = [
        {
          id: 'sc1',
          html: 'Cormen, T.H. (2022) <em>Introduction to Algorithms</em>. MIT Press.',
          plain: 'Cormen, T.H. (2022) Introduction to Algorithms. MIT Press.'
        }
      ];
      storage.set('mlntool_citations', savedCitations);
      renderSavedCitations();
    }
    updateDashboard();
    showToast('Sample data loaded!');
  });

  updateDashboard();
})();
