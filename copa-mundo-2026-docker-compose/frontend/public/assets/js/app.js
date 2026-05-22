/* Copa do Mundo 2026 — Bracket completo
 * Fluxo:
 *   grupos  -> 32 vagas selecionadas em pares (na ordem dos confrontos)
 *   r32     -> placares; selecionar vencedores em pares -> 16 vagas
 *   r16     -> idem
 *   quartas -> idem
 *   semi    -> placares; 2 maiores -> final, 2 menores -> 3º lugar (automático)
 *   3º      -> placar (com pênaltis em empate); proclama 3º colocado
 *   final   -> placar (com pênaltis em empate); proclama campeão
 */

const PHASES = [
  { id: 'groups',  label: 'Fase de Grupos' },
  { id: 'r32',     label: 'Segunda Fase' },
  { id: 'r16',     label: 'Oitavas' },
  { id: 'qf',      label: 'Quartas' },
  { id: 'sf',      label: 'Semifinal' },
  { id: 'third',   label: 'Terceiro Lugar' },
  { id: 'final',   label: 'Final' },
];

const PHASE_LABEL_DB = {
  groups: 'Fase de Grupos',
  r32: 'Segunda Fase',
  r16: 'Oitavas de Final',
  qf:  'Quartas de Final',
  sf:  'Semifinal',
  third: 'Terceiro Lugar',
  final: 'Final'
};

const SLOTS_NEEDED = { groups: 32, r32: 16, r16: 8, qf: 4, sf: 2 };

let state = null;        // estado completo persistido
let currentPhase = 'groups';
let pendingPair = [];    // pares clicados em sequência

// ---------------- INIT ----------------
(async function init() {
  try {
    const s = await API.session();
    if (!s.logged) return location.href = 'index.html';
    document.getElementById('user-name').textContent = s.username;
  } catch { return location.href = 'index.html'; }

  const r = await API.getState();
  state = r.state || defaultState();
  renderNav();
  renderPhase();
  bindUserMenu();
  document.getElementById('cta').addEventListener('click', commitPair);
})();

function defaultState() {
  return {
    advanced: { groups: [], r32: [], r16: [], qf: [], sf_top: [], sf_bottom: [] },
    matches: { r32: [], r16: [], qf: [], sf: [], third: [], final: [] },
    completed: { groups: false, r32: false, r16: false, qf: false, sf: false, third: false, final: false },
    champion: null, third_place: null
  };
}

async function persist() {
  try { await API.saveState(state); } catch (e) { toast('Falha ao salvar: ' + e.message); }
}

// ---------------- NAV ----------------
function renderNav() {
  const nav = document.getElementById('nav');
  nav.innerHTML = '';
  const unlocks = computeUnlocks();
  PHASES.forEach(p => {
    const b = document.createElement('button');
    b.dataset.phase = p.id;
    b.innerHTML = unlocks[p.id] ? p.label : `${p.label} <span class="lock">🔒</span>`;
    b.disabled = !unlocks[p.id];
    if (p.id === currentPhase) b.classList.add('active');
    b.addEventListener('click', () => {
      if (!unlocks[p.id]) return toast(unlockMsg(p.id));
      currentPhase = p.id; pendingPair = [];
      renderNav(); renderPhase();
    });
    nav.appendChild(b);
  });
}

function computeUnlocks() {
  const c = state.completed;
  return {
    groups: true,
    r32: c.groups,
    r16: c.r32,
    qf:  c.r16,
    sf:  c.qf,
    third: c.sf,
    final: c.sf
  };
}
function unlockMsg(phase) {
  const map = {
    r32: 'Preencha as 32 vagas da Fase de Grupos antes de avançar.',
    r16: 'Defina os 16 vencedores da Segunda Fase antes de avançar.',
    qf:  'Defina os 8 vencedores das Oitavas antes de avançar.',
    sf:  'Defina os 4 vencedores das Quartas antes de avançar.',
    third: 'Termine a Semifinal antes de avançar.',
    final: 'Termine a Semifinal antes de avançar.'
  };
  return map[phase] || 'Fase ainda bloqueada.';
}

// ---------------- RENDER POR FASE ----------------
function renderPhase() {
  const main = document.getElementById('main');
  main.innerHTML = '';
  pendingPair = [];
  hideCTA();
  if (currentPhase === 'groups') return renderGroups(main);
  if (currentPhase === 'final' && state.champion) return renderChampion(main);
  if (currentPhase === 'third' && state.third_place) return renderThirdResult(main);
  return renderKnockout(main, currentPhase);
}

// ============ FASE DE GRUPOS ============
function renderGroups(main) {
  main.insertAdjacentHTML('beforeend', `
    <h1 class="page-title">Fase de Grupos</h1>
    <p class="page-sub">Clique nas seleções <b>na ordem do confronto</b> (a primeira clicada enfrenta a segunda). Preencha as 32 vagas.</p>
    <div class="progress-bar">
      <div class="progress-track"><div class="progress-fill" id="pf"></div></div>
      <div class="progress-text" id="pt"></div>
    </div>
    <div class="groups-grid" id="grid"></div>
  `);
  const grid = document.getElementById('grid');
  const advanced = new Set(state.advanced.groups.map(t => t.name));
  Object.keys(WC2026_GROUPS).forEach(g => {
    const card = document.createElement('div');
    card.className = 'group-card';
    card.innerHTML = `<h3>Grupo ${g}</h3>`;
    WC2026_GROUPS[g].forEach(team => {
      const row = document.createElement('div');
      row.className = 'team-row';
      if (advanced.has(team.name)) row.classList.add('locked');
      row.innerHTML = `<img class="flag" src="${flagUrl(team.code)}" alt=""><span class="team-name">${team.name}</span>`;
      row.addEventListener('click', () => onTeamClick(team, row));
      card.appendChild(row);
    });
    grid.appendChild(card);
  });
  updateGroupProgress();
}

function onTeamClick(team, row) {
  if (row.classList.contains('locked')) return;

  if (row.classList.contains('selected')) {
    row.classList.remove('selected');
    pendingPair = pendingPair.filter(t => t.name !== team.name);
    hideCTA();
    return;
  }

  // 🔒 Bloqueio: limite de 32 seleções na fase de grupos
  if (currentPhase === 'groups') {
    const jaConfirmadas = state.advanced.groups.length;
    if (jaConfirmadas + pendingPair.length + 1 > SLOTS_NEEDED.groups) {
      return toast('Limite atingido: você já selecionou as 32 seleções permitidas na Fase de Grupos.');
    }
  }

  if (pendingPair.length >= 2) {
    return toast('Confirme ou desmarque o par atual antes de clicar em mais seleções.');
  }

  row.classList.add('selected');
  pendingPair.push(team);

  if (pendingPair.length === 2) showCTA('Adicionar à Segunda Fase →');
  else hideCTA();
}

async function commitPair() {
  if (pendingPair.length !== 2) return;
  if (currentPhase === 'groups') {
    state.advanced.groups.push(...pendingPair);
    state.matches.r32.push({ a: pendingPair[0], b: pendingPair[1], sa: '', sb: '', pa: '', pb: '' });
  } else {
    // knockouts: avança vencedores selecionados
    const next = nextAdvancedKey(currentPhase);
    state.advanced[next].push(...pendingPair);
    if (next !== 'sf_top' && next !== 'sf_bottom') {
      // monta confrontos da próxima fase
      const nextPhase = nextPhaseId(currentPhase);
      state.matches[nextPhase].push({ a: pendingPair[0], b: pendingPair[1], sa:'', sb:'', pa:'', pb:'' });
    }
  }
  pendingPair = [];
  await persist();
  // verifica se completou
  await checkPhaseComplete();
  renderPhase();
  renderNav();
}

function nextAdvancedKey(phase) {
  return { r32: 'r32', r16: 'r16', qf: 'qf' }[phase];
}
function nextPhaseId(phase) {
  return { groups: 'r32', r32: 'r16', r16: 'qf', qf: 'sf' }[phase];
}

async function checkPhaseComplete() {
  if (currentPhase === 'groups' && state.advanced.groups.length === 32) {
    state.completed.groups = true;
    // salva eliminados
    const all = [];
    Object.values(WC2026_GROUPS).forEach(g => g.forEach(t => all.push(t)));
    const advNames = new Set(state.advanced.groups.map(t => t.name));
    const elim = all.filter(t => !advNames.has(t.name));
    await API.saveEliminated(PHASE_LABEL_DB.groups, elim).catch(()=>{});
    toast('Fase de grupos completa! Segunda Fase desbloqueada.', true);
    await persist();
  }
}

function updateGroupProgress() {
  const n = state.advanced.groups.length;
  const need = SLOTS_NEEDED.groups;
  document.getElementById('pf').style.width = `${(n / need) * 100}%`;
  document.getElementById('pt').textContent = `${n}/${need} seleções`;
}

// ============ FASES ELIMINATÓRIAS (R32, R16, QF, SF) ============
function renderKnockout(main, phase) {
  const titles = { r32:'Segunda Fase', r16:'Oitavas de Final', qf:'Quartas de Final', sf:'Semifinal', third:'Terceiro Lugar', final:'Final' };
  main.insertAdjacentHTML('beforeend', `
    <h1 class="page-title">${titles[phase]}</h1>
    <p class="page-sub">Digite os placares. ${phase==='sf' ? 'As 2 seleções com maior placar vão à Final; as 2 com menor placar disputam o 3º lugar.' : 'Após preencher todos, clique nos vencedores em pares (na ordem dos próximos confrontos).'}</p>
    <div class="matches-grid" id="grid"></div>
  `);
  const grid = document.getElementById('grid');
  const matches = state.matches[phase];
  const allScored = matches.every(m => m.sa !== '' && m.sb !== '' && !needsPenaltiesUnresolved(m));

  const winners = (phase === 'sf') ? null : computeWinners(matches);

  matches.forEach((m, idx) => {
    grid.appendChild(renderMatchCard(phase, idx, m, allScored, winners));
  });

  if (phase === 'sf' && allScored && !state.completed.sf) {
    finalizeSemifinal();
  }
}

function needsPenaltiesUnresolved(m) {
  // se tempo normal empatou, precisa de pênaltis preenchidos com vencedor definido
  if (m.sa === '' || m.sb === '') return true;
  if (Number(m.sa) !== Number(m.sb)) return false;
  return m.pa === '' || m.pb === '' || Number(m.pa) === Number(m.pb);
}

function computeWinners(matches) {
  return matches.map(m => {
    if (m.sa === '' || m.sb === '') return null;
    const a = Number(m.sa), b = Number(m.sb);
    if (a > b) return m.a;
    if (b > a) return m.b;
    if (m.pa === '' || m.pb === '') return null;
    const pa = Number(m.pa), pb = Number(m.pb);
    if (pa > pb) return m.a;
    if (pb > pa) return m.b;
    return null;
  });
}

function renderMatchCard(phase, idx, m, allScored, winners) {
  const card = document.createElement('div');
  card.className = 'match-card';
  const isTie = m.sa !== '' && m.sb !== '' && Number(m.sa) === Number(m.sb);
  const winner = winners ? winners[idx] : null;
  const advancedNames = new Set((state.advanced[nextAdvancedKey(phase)] || []).map(t => t.name));

  function sideHTML(team, scoreVal, penVal, side) {
    const isWinner = winner && winner.name === team.name;
    const isLoser = winner && winner.name !== team.name;
    const isAdvanced = advancedNames.has(team.name);
    const cls = ['match-side'];
    if (allScored && phase !== 'sf') cls.push('clickable');
    if (isLoser) cls.push('loser');
    if (isAdvanced) cls.push('selected');
    return `
      <div class="${cls.join(' ')}" data-side="${side}">
        <div class="team-info">
          <img class="flag" src="${flagUrl(team.code)}" alt="">
          <span class="team-name">${team.name}</span>
        </div>
        <input class="score" type="number" min="0" max="30" value="${scoreVal}" data-field="s${side}">
      </div>`;
  }

  card.innerHTML = `
    <div class="match-head">Jogo ${idx + 1}</div>
    ${sideHTML(m.a, m.sa, m.pa, 'a')}
    ${sideHTML(m.b, m.sb, m.pb, 'b')}
    <div class="pen-block" style="display:${isTie ? 'block' : 'none'}">
      <div class="pen-label">Pênaltis (empate no tempo normal)</div>
      <div class="match-side"><div class="team-info"><img class="flag" src="${flagUrl(m.a.code)}" alt=""><span class="team-name">${m.a.name}</span></div><input class="pen" type="number" min="0" max="30" value="${m.pa}" data-field="pa"></div>
      <div class="match-side"><div class="team-info"><img class="flag" src="${flagUrl(m.b.code)}" alt=""><span class="team-name">${m.b.name}</span></div><input class="pen" type="number" min="0" max="30" value="${m.pb}" data-field="pb"></div>
    </div>
  `;

  // listeners de placar
  card.querySelectorAll('input').forEach(inp => {
    inp.addEventListener('input', async () => {
      const f = inp.dataset.field;
      m[f] = inp.value;
      await persist();
      await API.saveMatch({
        phase: PHASE_LABEL_DB[phase], match_index: idx,
        team_a: m.a.name, team_b: m.b.name,
        score_a: m.sa, score_b: m.sb, pen_a: m.pa, pen_b: m.pb
      }).catch(()=>{});
      // re-render leve para atualizar pênaltis e cliques
      renderPhase(); renderNav();
    });
  });

  // cliques no vencedor
  if (allScored && phase !== 'sf' && winner) {
    card.querySelectorAll('.match-side.clickable').forEach(el => {
      const sideKey = el.dataset.side;
      if (!sideKey) return;
      const team = sideKey === 'a' ? m.a : m.b;
      if (winner.name !== team.name) return; // só vencedor é clicável
      if (advancedNames.has(team.name)) return;
      el.style.cursor = 'pointer';
      el.addEventListener('click', () => {
        if (pendingPair.find(t => t.name === team.name)) {
          pendingPair = pendingPair.filter(t => t.name !== team.name);
          el.classList.remove('selected');
        } else {
          if (pendingPair.length >= 2) return toast('Confirme ou desmarque o par atual.');
          pendingPair.push(team);
          el.classList.add('selected');
        }
        if (pendingPair.length === 2) showCTA(`Adicionar a ${PHASE_LABEL_DB[nextPhaseId(phase)]} →`);
        else hideCTA();
      });
    });
  }

  // se completou todas seleções da fase, marca completed e salva eliminados
  if (allScored && phase !== 'sf') {
    const need = SLOTS_NEEDED[phase];
    if ((state.advanced[nextAdvancedKey(phase)] || []).length === need && !state.completed[phase]) {
      state.completed[phase] = true;
      const losers = computeLosers(state.matches[phase]);
      API.saveEliminated(PHASE_LABEL_DB[phase], losers).catch(()=>{});
      toast(`${PHASE_LABEL_DB[phase]} completa!`, true);
      persist();
    }
  }

  return card;
}

function computeLosers(matches) {
  const winners = computeWinners(matches);
  const losers = [];
  matches.forEach((m, i) => {
    const w = winners[i];
    if (!w) return;
    losers.push(w.name === m.a.name ? m.b : m.a);
  });
  return losers;
}

// ============ SEMIFINAL: distribuição automática ============
async function finalizeSemifinal() {
  const ms = state.matches.sf;
  // Regra: o vencedor de cada jogo da semifinal vai para a Final;
  // os dois perdedores se enfrentam na disputa do 3º lugar.
  const finalists = [];
  const thirdContenders = [];
  ms.forEach(m => {
    const totalA = Number(m.sa) + (m.pa !== '' ? Number(m.pa) : 0);
    const totalB = Number(m.sb) + (m.pb !== '' ? Number(m.pb) : 0);
    if (totalA >= totalB) {
      finalists.push(m.a);
      thirdContenders.push(m.b);
    } else {
      finalists.push(m.b);
      thirdContenders.push(m.a);
    }
  });

  state.matches.final = [{ a: finalists[0], b: finalists[1], sa:'', sb:'', pa:'', pb:'' }];
  state.matches.third = [{ a: thirdContenders[0], b: thirdContenders[1], sa:'', sb:'', pa:'', pb:'' }];
  state.advanced.sf_top = finalists;
  state.advanced.sf_bottom = thirdContenders;
  state.completed.sf = true;

  // Eliminados da semi = os 2 com menores placares (vão pro 3º lugar — não estão eliminados ainda).
  // Mas conforme pedido, "Eliminados - Semifinal" guarda as que NÃO foram pra final.
  // Essas duas só serão eliminadas após o jogo do 3º lugar; aqui não salvamos ainda.
  await persist();
  toast('Semifinal definida! Final e Terceiro Lugar desbloqueados.', true);
}

// ============ TERCEIRO LUGAR ============
function renderThirdResult(main) {
  const m = state.matches.third[0];
  const winner = computeWinners([m])[0];
  if (!winner) return renderKnockout(main, 'third'); // fallback
  main.innerHTML = `
    <div class="champion-stage">
      <img class="flag-big" src="${flagUrl(winner.code).replace('w80','w320')}" alt="">
      <div class="champion-msg">Parabéns à ${winner.name}!</div>
      <div class="champion-sub">Medalha de Bronze — 3º Lugar Copa do Mundo 2026</div>
    </div>`;
}

// ============ FINAL — campeão ============
function renderChampion(main) {
  const m = state.matches.final[0];
  const champ = state.champion;
  main.innerHTML = `
    <div class="champion-stage">
      <img class="flag-big" src="${flagUrl(champ.code).replace('w80','w320')}" alt="">
      <div class="champion-msg">${champ.name} é a(o) grande Campeã(o) do Mundo!</div>
      <div class="champion-sub">FIFA World Cup 2026 — Final ${champ.name} ${m.sa}${m.pa!==''?' ('+m.pa+')':''} x ${m.sb}${m.pb!==''?' ('+m.pb+')':''} ${m.a.name===champ.name?m.b.name:m.a.name}</div>
    </div>`;
}

// Hook especial para detectar fim do 3º e da final
function maybeFinalize() {
  // Terceiro Lugar
  if (currentPhase === 'third') {
    const m = state.matches.third[0];
    if (m && !needsPenaltiesUnresolved(m)) {
      const winner = computeWinners([m])[0];
      if (winner && !state.third_place) {
        state.third_place = winner;
        // Salvar eliminados da Semifinal: os dois perdedores (semifinalistas que não foram à final)
        const semiLosers = state.advanced.sf_bottom;
        API.saveEliminated(PHASE_LABEL_DB.sf, semiLosers).catch(()=>{});
        // Eliminado do jogo de 3º (4º colocado)
        const fourth = winner.name === m.a.name ? m.b : m.a;
        API.saveEliminated(PHASE_LABEL_DB.third, [fourth]).catch(()=>{});
        state.completed.third = true;
        persist();
      }
    }
  }
  // Final
  if (currentPhase === 'final') {
    const m = state.matches.final[0];
    if (m && !needsPenaltiesUnresolved(m)) {
      const winner = computeWinners([m])[0];
      if (winner && !state.champion) {
        state.champion = winner;
        const runnerUp = winner.name === m.a.name ? m.b : m.a;
        API.saveEliminated(PHASE_LABEL_DB.final, [runnerUp]).catch(()=>{});
        state.completed.final = true;
        persist();
      }
    }
  }
}

// Sobrepõe renderPhase para terminar 3º/final
const _origRender = renderPhase;
renderPhase = function () {
  maybeFinalize();
  _origRender();
};

// ---------------- UI helpers ----------------
function showCTA(text) {
  const cta = document.getElementById('cta');
  cta.textContent = text;
  cta.classList.add('show');
}
function hideCTA() { document.getElementById('cta').classList.remove('show'); }

let toastTimer;
function toast(msg, success=false) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.style.background = success ? 'linear-gradient(135deg,#2ce3c4,#7b5cff)' : '#ff4d6d';
  t.style.color = success ? '#0a0e27' : '#fff';
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2800);
}

function bindUserMenu() {
  const menu = document.getElementById('user-menu');
  document.getElementById('user-btn').addEventListener('click', e => { e.stopPropagation(); menu.classList.toggle('open'); });
  document.addEventListener('click', () => menu.classList.remove('open'));
  document.getElementById('btn-logout').addEventListener('click', async () => { await API.logout(); location.href = 'index.html'; });
  document.getElementById('btn-eliminated').addEventListener('click', openEliminatedModal);
  document.getElementById('modal-close').addEventListener('click', () => document.getElementById('modal').classList.remove('show'));
}

async function openEliminatedModal() {
  document.getElementById('user-menu').classList.remove('open');
  const modal = document.getElementById('modal');
  const content = document.getElementById('modal-content');
  content.innerHTML = '<p class="page-sub">Carregando…</p>';
  modal.classList.add('show');
  try {
    const r = await API.getEliminated();
    const rawEliminated = r?.eliminated;
    const normalized = Array.isArray(rawEliminated)
      ? rawEliminated
      : rawEliminated && typeof rawEliminated === 'object'
        ? Object.entries(rawEliminated).flatMap(([phase, teams]) =>
            (Array.isArray(teams) ? teams : []).map(team => ({
              phase,
              team_code: team?.team_code || team?.code || '',
              team_name: team?.team_name || team?.name || String(team || '')
            }))
          )
        : [];

    const byPhase = {};
    normalized.forEach(e => {
      if (!e || !e.phase) return;
      (byPhase[e.phase] = byPhase[e.phase] || []).push(e);
    });
    const order = ['Fase de Grupos','Segunda Fase','Oitavas de Final','Quartas de Final','Semifinal','Terceiro Lugar','Final'];
    if (!Object.keys(byPhase).length) {
      content.innerHTML = '<p class="page-sub">Nenhuma seleção eliminada ainda. Comece pela fase de grupos!</p>';
      return;
    }
    content.innerHTML = order.filter(p => byPhase[p]).map(p => `
      <h3>Eliminados — ${p}</h3>
      <div class="elim-list">
        ${byPhase[p].map(t => `<span class="elim-pill"><img class="flag" src="${flagUrl(t.team_code)}" alt="">${t.team_name}</span>`).join('')}
      </div>
    `).join('');
  } catch (e) {
    content.innerHTML = `<p class="page-sub">Erro ao carregar: ${e.message}</p>`;
  }
}
