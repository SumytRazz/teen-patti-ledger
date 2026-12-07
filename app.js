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
    ['setup', 'game', 'roundHistory', 'summary'].forEach((screen) =>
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
      players: names.map((name, id) => ({ name, id, active: true })),
      rounds: [],
      roundNumber: 1,
      dataDownloaded: false,
    };
    persist();
    renderGame();
    showScreen('game');
  };

  function activePlayers() {
    return state.players.filter((player) => player.active !== false);
  }

  function computeTotals() {
    const totals = state.players.map((player) => ({
      id: player.id,
      name: player.name,
      active: player.active !== false,
      contributed: 0,
      won: 0,
      net: 0,
    }));

    state.rounds.forEach((round) => {
      round.players.forEach((entry, i) => {
        const totalIndex = state.players.findIndex((player) =>
          entry.playerId !== undefined
            ? player.id === entry.playerId
            : player.name === entry.name);
        if (totalIndex < 0) return;

        totals[totalIndex].contributed += entry.contribution;
        const wonRound = round.winnerId !== undefined
          ? entry.playerId === round.winnerId
          : i === round.winnerIndex;
        if (wonRound) totals[totalIndex].won += round.pot;
        totals[totalIndex].net += entry.net;
      });
    });

    return totals;
  }

  function currentContributions() {
    return activePlayers().map((_, i) => {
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
    $('playerCount').textContent = `${activePlayers().length} active / ${state.players.length} total players`;
    $('bootCaption').textContent = `Boot ${formatMoney(state.boot)} per player`;

    renderPlayerTable();
    updatePot();
    renderBalances();
    renderRecentHistory();
  }

  function renderPlayerTable() {
    const players = activePlayers();
    const rows = players.map((player, i) => `
      <tr id="card${i}">
        <td class="player-name">${escapeHtml(player.name)}</td>
        <td class="bet-cell">
          <div class="field">
            <input id="bet${i}" aria-label="Bet amount for ${escapeHtml(player.name)}"
                   type="number" min="0" step="1" inputmode="numeric" placeholder="Optional">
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
            <th>PLAYER</th><th>BET AMOUNT (₹)</th><th>CONTRIBUTION</th><th class="winner-head">WINNER</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>`;

    players.forEach((_, i) => {
      $('bet' + i).oninput = () => {
        markDirty();
        persist();
        updatePot();
      };

      document.querySelector(`input[name="winner"][value="${i}"]`).onchange = () => {
        markDirty();
        persist();
        players.forEach((_, j) => $('card' + j).classList.toggle('win', i === j));
      };
    });


  }

  function updatePot() {
    $('potValue').textContent = formatMoney(sum(currentContributions()));

    activePlayers().forEach((_, i) => {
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
        <span>${escapeHtml(t.name)}${t.active ? '' : ' (removed)'}</span>
        <b class="${signClass(t.net)}">${t.net > 0 ? '+' : ''}${formatMoney(t.net)}</b>
      </div>`).join('');
  }

  function renderRecentHistory() {
    const recent = state.rounds.slice(-5).reverse();
    $('recentHistoryCount').textContent = `${recent.length} of ${state.rounds.length} saved`;
    $('recentHistory').innerHTML = recent.length
      ? recent.map(historyRowHtml).join('')
      : '<p class="muted">Saved rounds will appear here.</p>';
  }

  function renderHistory() {
    const count = state.rounds.length;
    $('historyCount').textContent = `${count} saved round${count === 1 ? '' : 's'}`;
    $('history').innerHTML = count
      ? state.rounds.slice().reverse().map(historyRowHtml).join('')
      : '<p class="muted">No rounds have been saved yet.</p>';
  }

  function historyRowHtml(round) {
    const winnerEntry = round.winnerId !== undefined
      ? round.players.find((entry) => entry.playerId === round.winnerId)
      : round.players[round.winnerIndex];
    const winnerName = round.winnerName || winnerEntry?.name || 'Unknown player';
    const contributions = round.players
      .map((entry) => `${escapeHtml(entry.name)} ${formatMoney(entry.contribution)}`)
      .join(' · ');

    return `
      <div class="historyrow">
        <span class="rn">#${round.number}</span>
        <div>
          <b>${escapeHtml(winnerName)} won</b>
          <small>${contributions}</small>
        </div>
        <b>${formatMoney(round.pot)}</b>
      </div>`;
  }

  function validateBets() {
    for (let i = 0; i < activePlayers().length; i++) {
      const bet = $('bet' + i).value;
      if (bet !== '' && (!Number.isInteger(+bet) || +bet < 0)) {
        return `Bet for ${activePlayers()[i].name} must be a whole amount of zero or more.`;
      }
    }
    return '';
  }

  $('openAddPlayer').onclick = () => {
    setError('addPlayerErr');
    $('newPlayerName').value = '';

    if (activePlayers().length >= MAX_PLAYERS) {
      toast(`This game already has ${MAX_PLAYERS} players`);
      return;
    }
    $('addPlayerDialog').showModal();
    $('newPlayerName').focus();
  };

  function renderRemovePlayerRows() {
    const players = activePlayers();
    $('removePlayerRows').innerHTML = players.map((player) => `
      <tr>
        <td>${escapeHtml(player.name)}</td>
        <td><button class="btn danger remove-player" type="button" data-remove-player="${player.id}">Remove</button></td>
      </tr>`).join('');

    document.querySelectorAll('[data-remove-player]').forEach((button) => {
      button.onclick = () => {
        const remaining = activePlayers();
        if (remaining.length <= MIN_PLAYERS) {
          setError('removePlayerErr', `At least ${MIN_PLAYERS} players must remain in the game.`);
          return;
        }
        const player = state.players.find((item) =>
          item.active !== false && String(item.id) === button.dataset.removePlayer);
        if (!player) return;

        player.active = false;
        markDirty();
        persist();
        $('removePlayerDialog').close();
        renderGame();
        toast(`${player.name} removed from future rounds`);
      };
    });
  }

  $('openRemovePlayer').onclick = () => {
    setError('removePlayerErr');
    if (activePlayers().length <= MIN_PLAYERS) {
      toast(`At least ${MIN_PLAYERS} players must remain in the game`);
      return;
    }

    renderRemovePlayerRows();
    $('removePlayerDialog').showModal();
  };

  $('cancelRemovePlayer').onclick = () => $('removePlayerDialog').close();

  $('cancelAddPlayer').onclick = () => $('addPlayerDialog').close();

  $('confirmAddPlayer').onclick = () => {
    setError('addPlayerErr');
    const name = $('newPlayerName').value.trim();

    if (activePlayers().length >= MAX_PLAYERS) {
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

    const pendingBets = activePlayers().map((_, i) => $('bet' + i).value);
    const selectedWinner = document.querySelector('input[name="winner"]:checked')?.value;

    const id = Math.max(-1, ...state.players.map((player, index) => player.id ?? index)) + 1;
    state.players.push({ name, id, active: true });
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

    const players = activePlayers();
    const contributions = currentContributions();
    const pot = sum(contributions);
    const winnerIndex = +selected.value;

    markDirty();
    state.rounds.push({
      number: state.roundNumber,
      winnerIndex,
      winnerId: players[winnerIndex].id,
      winnerName: players[winnerIndex].name,
      pot,
      players: players.map((player, i) => ({
        playerId: player.id,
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

  $('clearRound').onclick = () => {
    renderGame();
    toast('Current round inputs cleared');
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
          <td>${escapeHtml(t.name)}${t.active ? '' : ' (removed)'}</td>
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
      `${t.name}${t.active ? '' : ' (removed)'}: Contributed ${formatMoney(t.contributed)}, Won ${formatMoney(t.won)}, ` +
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

  $('openHistory').onclick = () => {
    renderHistory();
    showScreen('roundHistory');
  };

  $('backFromHistory').onclick = () => {
    renderGame();
    showScreen('game');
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
      ['Player', 'Status', 'Contributed', 'Won', 'Net result'],
      ...computeTotals().map((t) => [t.name, t.active ? 'Active' : 'Removed', t.contributed, t.won, t.net]),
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