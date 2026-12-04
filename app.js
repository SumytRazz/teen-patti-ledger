(() => {
  'use strict';

  const STORAGE_KEY = 'teen-patti-ledger-v1';
  const ARCHIVE_KEY = 'teen-patti-sessions-v1';
  const MIN_PLAYERS = 2;
  const MAX_PLAYERS = 10;
  const MAX_SAVED_SESSIONS = 50;
  const TOAST_MS = 1900;

  const $ = (id) => document.getElementById(id);

  let state = null;
  let returnState = null;
  let returnScreen = 'setup';
  let viewingSavedId = null;

  const escapeHtml = (value) =>
    String(value).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }[c]));

  const formatMoney = (n) =>
    '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });

  const signClass = (n) => (n > 0 ? 'pos' : n < 0 ? 'neg' : 'zero');

  const setError = (id, message = '') => {
    $(id).textContent = message;
  };

  const showScreen = (id) => {
    ['setup', 'game', 'summary'].forEach((screen) =>
      $(screen).classList.toggle('active', screen === id));
  };

  function toast(message) {
    $('toast').textContent = message;
    $('toast').classList.add('show');
    setTimeout(() => $('toast').classList.remove('show'), TOAST_MS);
  }

  function markDirty() {
    state.dataDownloaded = false;
  }

  function nextRoundNumber() {
    return state.rounds.length
      ? Math.max(...state.rounds.map((round) => round.number)) + 1
      : 1;
  }

  function persist() {
    try {
      if (state) localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      else localStorage.removeItem(STORAGE_KEY);
    } catch (e) {
      toast('Could not save locally; session remains open');
    }
  }

  function loadCurrentGame() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      const looksValid =
        saved &&
        Number.isFinite(saved.boot) &&
        Array.isArray(saved.players) &&
        Array.isArray(saved.rounds);
      return looksValid ? saved : null;
    } catch (e) {
      return null;
    }
  }

  function getSavedSessions() {
    try {
      const value = JSON.parse(localStorage.getItem(ARCHIVE_KEY));
      return Array.isArray(value) ? value : [];
    } catch (e) {
      return [];
    }
  }

  function saveSessionLocally() {
    if (!state) return false;
    try {
      const sessions = getSavedSessions();
      const snapshot = JSON.parse(JSON.stringify(state));

      const alreadySaved = sessions.some(
        (item) => JSON.stringify(item.session) === JSON.stringify(snapshot));
      if (alreadySaved) return true;

      sessions.unshift({
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
        savedAt: new Date().toISOString(),
        session: snapshot,
      });
      localStorage.setItem(ARCHIVE_KEY, JSON.stringify(sessions.slice(0, MAX_SAVED_SESSIONS)));
      return true;
    } catch (e) {
      return false;
    }
  }

  function renderSavedSessions() {
    const sessions = getSavedSessions();

    $('savedSessionsList').innerHTML = sessions.length
      ? sessions.map(savedSessionRowHtml).join('')
      : '<p class="muted">No saved sessions yet. Use “Save locally” in a session summary.</p>';

    document.querySelectorAll('[data-view-session]').forEach((button) => {
      button.onclick = () => viewSavedSession(button.dataset.viewSession);
    });

    document.querySelectorAll('[data-delete-session]').forEach((button) => {
      button.onclick = () => {
        const remaining = getSavedSessions().filter(
          (item) => item.id !== button.dataset.deleteSession);
        localStorage.setItem(ARCHIVE_KEY, JSON.stringify(remaining));
        renderSavedSessions();
        toast('Saved session deleted');
      };
    });
  }

  function savedSessionRowHtml(item) {
    const { session, savedAt, id } = item;
    const title = `${session.players.length} players · ${session.rounds.length} rounds`;
    const subtitle = `${new Date(savedAt).toLocaleString()} · Boot ${formatMoney(session.boot)}`;

    return `
      <div class="saved-session">
        <div>
          <b>${escapeHtml(title)}</b>
          <small>${escapeHtml(subtitle)}</small>
        </div>
        <div class="saved-session-actions">
          <button class="btn alt" type="button" data-view-session="${escapeHtml(id)}">View</button>
          <button class="btn danger" type="button" data-delete-session="${escapeHtml(id)}">Delete</button>
        </div>
      </div>`;
  }

  function setSavedViewMode(isViewing) {
    $('saveLocal').hidden = isViewing;
    $('backGame').hidden = isViewing;
    $('newGame').hidden = isViewing;
    $('backSaved').hidden = !isViewing;
    $('viewSavedData').disabled = isViewing;
  }

  function viewSavedSession(id) {
    const item = getSavedSessions().find((entry) => entry.id === id);
    if (!item) return;

    returnState = state;
    returnScreen = document.querySelector('.screen.active')?.id || 'setup';
    viewingSavedId = id;
    state = item.session;

    renderSummary();
    setSavedViewMode(true);
    $('savedDataDialog').close();
    showScreen('summary');
  }

  function syncDownloadedFlag() {
    if (!viewingSavedId) {
      persist();
      return;
    }
    try {
      const sessions = getSavedSessions();
      const item = sessions.find((entry) => entry.id === viewingSavedId);
      if (item) {
        item.session.dataDownloaded = state.dataDownloaded;
        localStorage.setItem(ARCHIVE_KEY, JSON.stringify(sessions));
      }
    } catch (e) {
    }
  }

  $('next').onclick = () => {
    setError('setupErr');

    const boot = $('boot').value;
    const count = Number($('count').value);

    if (boot === '' || !Number.isFinite(+boot) || +boot < 0) {
      setError('setupErr', 'Enter a boot amount of zero or more.');
      return;
    }
    if (!Number.isInteger(count) || count < MIN_PLAYERS || count > MAX_PLAYERS) {
      setError('setupErr', `Choose between ${MIN_PLAYERS} and ${MAX_PLAYERS} players.`);
      return;
    }

    $('names').innerHTML = Array.from({ length: count }, (_, i) => `
      <div class="namefield">
        <span>${i + 1}</span>
        <div class="field">
          <label for="name${i}">PLAYER ${i + 1} NAME</label>
          <input id="name${i}" maxlength="30" placeholder="Enter name">
        </div>
      </div>`).join('');
    $('nameStage').hidden = false;
  };

  $('backSetup').onclick = () => {
    $('nameStage').hidden = true;
    setError('nameErr');
  };

  $('start').onclick = () => {
    const names = [...$('names').querySelectorAll('input')].map((input) => input.value.trim());

    if (names.some((name) => !name)) {
      setError('nameErr', 'Please fill in every player name.');
      return;
    }
    const uniqueCount = new Set(names.map((name) => name.toLocaleLowerCase())).size;
    if (uniqueCount !== names.length) {
      setError('nameErr', 'Player names must be unique. Change the duplicate name.');
      return;
    }

    state = {
      boot: +$('boot').value,
      players: names.map((name, id) => ({ name, id })),
      rounds: [],
      roundNumber: 1,
      dataDownloaded: false,
    };
    persist();
    renderGame();
    showScreen('game');
  };

  function computeTotals() {
    const totals = state.players.map((player) => ({
      name: player.name,
      contributed: 0,
      won: 0,
      net: 0,
    }));

    state.rounds.forEach((round) => {
      round.players.forEach((entry, i) => {
        totals[i].contributed += entry.contribution;
        if (i === round.winnerIndex) totals[i].won += round.pot;
        totals[i].net += entry.net;
      });
    });

    return totals;
  }

  function currentContributions() {
    return state.players.map((_, i) => {
      const bet = $('bet' + i)?.value ?? '';
      return state.boot + (bet === '' ? 0 : Number(bet));
    });
  }

  const sum = (numbers) => numbers.reduce((a, b) => a + b, 0);

  function computeSettlements(totals) {
    const EPS = 0.005;
    const byAmountDesc = (a, b) => b.amount - a.amount;

    const debtors = totals
      .filter((t) => t.net < -EPS)
      .map((t) => ({ name: t.name, amount: -t.net }))
      .sort(byAmountDesc);
    const creditors = totals
      .filter((t) => t.net > EPS)
      .map((t) => ({ name: t.name, amount: t.net }))
      .sort(byAmountDesc);

    const payments = [];
    let d = 0;
    let c = 0;
    while (d < debtors.length && c < creditors.length) {
      const amount = Math.min(debtors[d].amount, creditors[c].amount);
      payments.push({ from: debtors[d].name, to: creditors[c].name, amount });

      debtors[d].amount -= amount;
      creditors[c].amount -= amount;
      if (debtors[d].amount < EPS) d++;
      if (creditors[c].amount < EPS) c++;
    }
    return payments;
  }

  function winLossTotals(totals) {
    return {
      won: sum(totals.map((t) => t.won)),
      lost: sum(totals.map((t) => (t.net < 0 ? -t.net : 0))),
    };
  }

  function renderGame() {
    if (!state) return;
    setError('roundErr');

    $('roundBadge').textContent = 'ROUND ' + state.roundNumber;
    $('playerCount').textContent = `${state.players.length} / ${MAX_PLAYERS} players`;
    $('bootCaption').textContent = `Boot ${formatMoney(state.boot)} per player`;

    renderPlayerTable();
    updatePot();
    renderBalances();
    renderHistory();
  }

  function renderPlayerTable() {
    const rows = state.players.map((player, i) => `
      <tr id="card${i}">
        <td class="player-name">${escapeHtml(player.name)}</td>
        <td class="bet-cell">
          <div class="field">
            <input id="bet${i}" aria-label="Bet amount for ${escapeHtml(player.name)}"
                   type="number" min="0" step="0.01" inputmode="decimal" placeholder="Optional">
          </div>
          <span class="bootonly" id="only${i}">Boot only</span>
        </td>
        <td class="contrib" id="contrib${i}">${formatMoney(state.boot)}</td>
        <td class="winner-cell">
          <label class="winner"><input type="radio" name="winner" value="${i}"> Winner</label>
        </td>
      </tr>`).join('');

    $('cards').innerHTML = `
      <table class="player-table">
        <thead>
          <tr>
            <th>PLAYER</th><th>BET AMOUNT (₹)</th><th>CONTRIBUTION</th><th>WINNER</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>`;

    state.players.forEach((_, i) => {
      $('bet' + i).oninput = () => {
        markDirty();
        persist();
        updatePot();
      };

      document.querySelector(`input[name="winner"][value="${i}"]`).onchange = () => {
        markDirty();
        persist();
        state.players.forEach((_, j) => $('card' + j).classList.toggle('win', i === j));
      };
    });
  }

  function updatePot() {
    $('potValue').textContent = formatMoney(sum(currentContributions()));

    state.players.forEach((_, i) => {
      const input = $('bet' + i);
      if (!input) return;

      const hasBet = input.value !== '';
      $('only' + i).hidden = hasBet;
      $('contrib' + i).textContent = formatMoney(state.boot + (hasBet ? Number(input.value) || 0 : 0));
    });
  }

  function renderBalances() {
    $('balances').innerHTML = computeTotals().map((t) => `
      <div class="balance">
        <span>${escapeHtml(t.name)}</span>
        <b class="${signClass(t.net)}">${t.net > 0 ? '+' : ''}${formatMoney(t.net)}</b>
      </div>`).join('');
  }

  function renderHistory() {
    const count = state.rounds.length;
    $('historyCount').textContent = `${count} round${count === 1 ? '' : 's'}`;

    $('history').innerHTML = count
      ? state.rounds.slice().reverse().map(historyRowHtml).join('')
      : '<p class="muted">Saved rounds will appear here.</p>';

    document.querySelectorAll('[data-del]').forEach((button) => {
      button.onclick = () => {
        state.rounds = state.rounds.filter((round) => round.number !== +button.dataset.del);
        markDirty();
        state.roundNumber = nextRoundNumber();
        persist();
        renderGame();
        toast('Round deleted; balances updated');
      };
    });
  }

  function historyRowHtml(round) {
    const winner = state.players[round.winnerIndex].name;
    const contributions = round.players
      .map((p) => `${escapeHtml(p.name)} ${formatMoney(p.contribution)}`)
      .join(' · ');

    return `
      <div class="historyrow">
        <span class="rn">#${round.number}</span>
        <div>
          <b>${escapeHtml(winner)} won</b>
          <small>${contributions}</small>
        </div>
        <b>${formatMoney(round.pot)}</b>
        <button data-del="${round.number}">Delete</button>
      </div>`;
  }

  function validateBets() {
    for (let i = 0; i < state.players.length; i++) {
      const bet = $('bet' + i).value;
      if (bet !== '' && (!Number.isFinite(+bet) || +bet < 0)) {
        return `Bet for ${state.players[i].name} must be zero or more.`;
      }
    }
    return '';
  }

  $('openAddPlayer').onclick = () => {
    setError('addPlayerErr');
    $('newPlayerName').value = '';

    if (state.players.length >= MAX_PLAYERS) {
      toast(`This game already has ${MAX_PLAYERS} players`);
      return;
    }
    $('addPlayerDialog').showModal();
    $('newPlayerName').focus();
  };

  $('cancelAddPlayer').onclick = () => $('addPlayerDialog').close();

  $('confirmAddPlayer').onclick = () => {
    setError('addPlayerErr');
    const name = $('newPlayerName').value.trim();

    if (state.players.length >= MAX_PLAYERS) {
      setError('addPlayerErr', `A game can have at most ${MAX_PLAYERS} players.`);
      return;
    }
    if (!name) {
      setError('addPlayerErr', 'Enter a player name.');
      return;
    }
    const isDuplicate = state.players.some(
      (p) => p.name.toLocaleLowerCase() === name.toLocaleLowerCase());
    if (isDuplicate) {
      setError('addPlayerErr', 'That name is already in this game. Choose a unique name.');
      return;
    }

    const pendingBets = state.players.map((_, i) => $('bet' + i).value);
    const selectedWinner = document.querySelector('input[name="winner"]:checked')?.value;

    state.players.push({ name, id: state.players.length });
    markDirty();
    $('addPlayerDialog').close();
    persist();
    renderGame();

    pendingBets.forEach((bet, i) => {
      if ($('bet' + i)) $('bet' + i).value = bet;
    });
    if (selectedWinner !== undefined) {
      const radio = document.querySelector(`input[name="winner"][value="${selectedWinner}"]`);
      if (radio) {
        radio.checked = true;
        radio.dispatchEvent(new Event('change'));
      }
    }
    updatePot();
    toast(`${name} added to the game`);
  };

  $('newPlayerName').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      $('confirmAddPlayer').click();
    }
  });

  $('saveRound').onclick = () => {
    setError('roundErr');

    const problem = validateBets();
    if (problem) {
      setError('roundErr', problem);
      return;
    }
    const selected = document.querySelector('input[name="winner"]:checked');
    if (!selected) {
      setError('roundErr', 'Select a winner before saving this round.');
      return;
    }

    const contributions = currentContributions();
    const pot = sum(contributions);
    const winnerIndex = +selected.value;

    markDirty();
    state.rounds.push({
      number: state.roundNumber,
      winnerIndex,
      pot,
      players: state.players.map((player, i) => ({
        name: player.name,
        contribution: contributions[i],
        net: (i === winnerIndex ? pot : 0) - contributions[i],
      })),
    });
    state.roundNumber++;

    persist();
    renderGame();
    toast('Round saved');
  };

  $('undo').onclick = () => {
    if (!state.rounds.length) {
      setError('roundErr', 'There is no saved round to undo.');
      return;
    }
    state.rounds.pop();
    markDirty();
    state.roundNumber = nextRoundNumber();
    persist();
    renderGame();
    toast('Last round undone');
  };

  $('clearRound').onclick = () => {
    renderGame();
    toast('Current round inputs cleared');
  };

  function renderSummary() {
    const totals = computeTotals();
    const payments = computeSettlements(totals);

    $('meta').textContent =
      `Boot ${formatMoney(state.boot)} · ${totals.length} players · ${state.rounds.length} rounds`;

    $('summaryRows').innerHTML = totals.map((t) => {
      const result =
        t.net > 0 ? 'Won ' + formatMoney(t.net) :
        t.net < 0 ? 'Lost ' + formatMoney(-t.net) :
        'Even';
      return `
        <tr>
          <td>${escapeHtml(t.name)}</td>
          <td>${formatMoney(t.contributed)}</td>
          <td>${formatMoney(t.won)}</td>
          <td class="${signClass(t.net)}"><b>${result}</b></td>
        </tr>`;
    }).join('');

    $('settles').innerHTML = payments.length
      ? payments.map((p) => `
          <div class="settle">
            ${escapeHtml(p.from)} pays <b>${escapeHtml(p.to)}</b> <b>${formatMoney(p.amount)}</b>
          </div>`).join('')
      : '<p class="pos">No payments due. Everyone is settled.</p>';

    const { won, lost } = winLossTotals(totals);
    const balanced = Math.abs(won - lost) < 0.011;
    $('check').innerHTML =
      `${balanced ? '✓' : '!'} Total won: <b>${formatMoney(won)}</b> · Total lost: <b>${formatMoney(lost)}</b><br>` +
      (balanced
        ? 'The session balances: total wins equal total losses.'
        : 'Totals do not match. Review saved rounds.');
    $('check').className = 'check ' + (balanced ? 'pos' : 'neg');
  }

  function buildTextSummary() {
    const totals = computeTotals();
    const payments = computeSettlements(totals);
    const { won, lost } = winLossTotals(totals);

    const playerLines = totals.map((t) =>
      `${t.name}: Contributed ${formatMoney(t.contributed)}, Won ${formatMoney(t.won)}, ` +
      `${t.net >= 0 ? 'Won' : 'Lost'} ${formatMoney(Math.abs(t.net))}`);

    const paymentLines = payments.length
      ? payments.map((p) => `${p.from} pays ${p.to} ${formatMoney(p.amount)}`)
      : ['No payments due. Everyone is settled.'];

    return [
      'TEEN PATTI SESSION SUMMARY',
      `Boot: ${formatMoney(state.boot)} · Players: ${totals.length} · Rounds: ${state.rounds.length}`,
      '',
      'PLAYER TOTALS',
      ...playerLines,
      '',
      'SETTLEMENT',
      ...paymentLines,
      '',
      `Total wins ${formatMoney(won)} = total losses ${formatMoney(lost)}.`,
    ].join('\n');
  }

  $('end').onclick = () => {
    setError('roundErr');
    renderSummary();
    showScreen('summary');
  };

  $('backGame').onclick = () => {
    renderGame();
    showScreen('game');
  };

  $('viewSavedData').onclick = () => {
    renderSavedSessions();
    $('savedDataDialog').showModal();
  };

  $('closeSavedData').onclick = () => $('savedDataDialog').close();

  $('saveLocal').onclick = () => {
    if (saveSessionLocally()) {
      renderSavedSessions();
      toast('Session saved on this device');
    } else {
      toast('Could not save locally; storage may be full');
    }
  };

  $('backSaved').onclick = () => {
    state = returnState;
    returnState = null;
    viewingSavedId = null;
    setSavedViewMode(false);

    if (returnScreen === 'game') {
      renderGame();
      showScreen('game');
    } else if (returnScreen === 'summary') {
      renderSummary();
      showScreen('summary');
    } else {
      showScreen('setup');
    }

    renderSavedSessions();
    $('savedDataDialog').showModal();
  };

  $('newGame').onclick = () => {
    const wantsDownload =
      state &&
      !state.dataDownloaded &&
      window.confirm('You have not downloaded this session data. Download it before starting a new game?');
    if (wantsDownload) $('download').click();

    if (state && !saveSessionLocally()) {
      toast('Could not save session locally; current game kept open');
      return;
    }

    state = null;
    persist();
    $('boot').value = '';
    $('count').value = '';
    $('nameStage').hidden = true;
    $('names').innerHTML = '';
    showScreen('setup');
  };

  function csvCell(value) {
    const raw = String(value ?? '');
    const looksLikeFormula = typeof value === 'string' && /^[\s\uFEFF]*[=+@-]/.test(raw);
    const safe = looksLikeFormula ? "'" + raw : raw;
    return '"' + safe.replace(/"/g, '""') + '"';
  }

  function buildCsvRows() {
    const rows = [
      ['Teen Patti session data'],
      ['Boot amount', state.boot],
      ['Players', state.players.length],
      ['Rounds', state.rounds.length],
      [],
      ['Player summary'],
      ['Player', 'Contributed', 'Won', 'Net result'],
      ...computeTotals().map((t) => [t.name, t.contributed, t.won, t.net]),
      [],
      ['Round details'],
      ['Round', 'Player', 'Winner', 'Boot', 'Bet', 'Contribution', 'Pot', 'Net'],
    ];

    state.rounds.forEach((round) => {
      round.players.forEach((p, i) => {
        rows.push([
          round.number,
          p.name,
          i === round.winnerIndex ? 'Yes' : 'No',
          state.boot,
          p.contribution - state.boot,
          p.contribution,
          round.pot,
          p.net,
        ]);
      });
    });

    return rows;
  }

  $('download').onclick = () => {
    setError('downloadErr');

    const csv = buildCsvRows().map((row) => row.map(csvCell).join(',')).join('\r\n');
    let url;

    try {
      if (!window.URL?.createObjectURL || !window.Blob) {
        throw new Error('Downloads are not supported by this browser.');
      }

      const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
      url = URL.createObjectURL(blob);

      const link = document.createElement('a');
      link.href = url;
      link.download = 'teen-patti-session.csv';
      link.hidden = true;
      document.body.appendChild(link);
      link.click();
      link.remove();

      state.dataDownloaded = true;
      syncDownloadedFlag();
      toast('Download started. Check your downloads.');
    } catch (e) {
      state.dataDownloaded = false;
      syncDownloadedFlag();
      setError('downloadErr', 'Could not start the download. Please try again.');
    } finally {
      if (url) setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  };

  function copyWithTextarea(text) {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    document.body.appendChild(textarea);
    textarea.select();
    if (!document.execCommand('copy')) throw new Error('Copy failed');
    textarea.remove();
  }

  $('share').onclick = async () => {
    try {
      const text = buildTextSummary();

      if (navigator.share) {
        await navigator.share({ title: 'Teen Patti Session Summary', text });
      } else if (navigator.clipboard && isSecureContext) {
        await navigator.clipboard.writeText(text);
        toast('Summary copied for sharing');
      } else {
        copyWithTextarea(text);
        toast('Summary copied for sharing');
      }
    } catch (e) {
      if (e.name !== 'AbortError') {
        setError('shareErr', 'Could not share automatically. Please try again or copy manually.');
      }
    }
  };

  state = loadCurrentGame();
  if (state) {
    renderGame();
    showScreen('game');
  }
  renderSavedSessions();
})();