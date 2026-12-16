/**
 * QUERY RUSH のクライアント。
 *
 * Issue #28 / #30 で、ホーム → モード選択 → プレイ → 結果 → 再挑戦/復習/ホームの
 * 画面遷移と、ハッシュルーティング（戻る/進む/直接URL/リロード）、日本語/英語の
 * 切り替えを追加した。ゲーム本体はサーバーモード（/api/*）とスタティックモード
 * （questions.json）のどちらでも同じ画面で動く。
 */
import {
  bestFor,
  clearRecords,
  history as loadHistory,
  loadLanguage,
  loadRecords,
  recordResult,
  saveLanguage,
  updateWrongIds,
  weakTags,
  wrongIds,
} from './records.js';
import { createGame } from './engine.js';
import { formatChoiceLabel } from './format.js';
import { DEFAULT_LANGUAGE, LANGUAGES, translate } from './i18n.js';

const $ = (id) => document.getElementById(id);

/** 関連作品。URL は既存リポジトリ/公開サイトで確認済み（Issue #28） */
const RELATED = [
  { key: 'footer.portfolio', href: 'https://tonbiattack.github.io/', desc: 'footer.portfolioDesc' },
  { key: 'footer.github', href: 'https://github.com/tonbiattack', desc: 'footer.githubDesc' },
  { key: 'work.typeDuel', href: 'https://tonbiattack.github.io/type-duel/', desc: 'footer.typeDuelDesc' },
  { key: 'work.algoPatterns', href: 'https://tonbiattack.github.io/algo-patterns/', desc: 'footer.algoDesc' },
  { key: 'work.sqlDetective', href: 'https://github.com/tonbiattack/sql-detective', desc: 'footer.sqlDetectiveDesc' },
  { key: 'work.securityVisualizer', href: 'https://tonbiattack.github.io/security-visualizer/', desc: 'footer.securityDesc' },
  { key: 'work.uiRush', href: 'https://tonbiattack.github.io/ui-rush/', desc: 'footer.uiRushDesc' },
  { key: 'work.typeRush', href: 'https://tonbiattack.github.io/type-rush/', desc: 'footer.typeRushDesc' },
];

const el = {
  app: $('app'),
  brandBtn: $('brand-btn'),
  homeBtn: $('home-btn'),
  langBtn: $('lang-btn'),
  homeScreen: $('home-screen'),
  playScreen: $('play-screen'),
  resultScreen: $('result-screen'),
  homeEyebrow: $('home-eyebrow'),
  homeTitle: $('home-title'),
  homeLead: $('home-lead'),
  homeStats: $('home-stats'),
  homeDialect: $('home-dialect'),
  homeModesTitle: $('home-modes-title'),
  modePicker: $('mode-picker'),
  setup: $('setup'),
  setupSelected: $('setup-selected'),
  limitRow: $('limit-row'),
  limitLabel: $('limit-label'),
  limitPicker: $('limit-picker'),
  untimedRow: $('untimed-row'),
  untimedToggle: $('untimed-toggle'),
  untimedLabel: $('untimed-label'),
  startBtn: $('start-btn'),
  startHint: $('start-hint'),
  weakTitle: $('weak-title'),
  weakList: $('weak-list'),
  historyTitle: $('history-title'),
  historyList: $('history-list'),
  clearBtn: $('clear-records-btn'),
  footerTitle: $('footer-title'),
  relatedGrid: $('related-grid'),
  modeBadge: $('mode-badge'),
  queuedBadge: $('queued-badge'),
  session: $('session'),
  sessionFill: $('session-fill'),
  sessionText: $('session-text'),
  scoreLabel: $('score-label'),
  score: $('score'),
  streakLabel: $('streak-label'),
  streak: $('streak'),
  correctLabel: $('correct-label'),
  correct: $('correct'),
  endBtn: $('end-btn'),
  sqlPanel: $('sql-panel'),
  sqlTitle: $('sql-title'),
  sqlCode: $('sql-code'),
  qMeta: $('q-meta'),
  tables: $('tables'),
  panelBefore: $('panel-before'),
  beforeTitle: $('before-title'),
  beforeBody: $('before-body'),
  arrow: $('arrow'),
  afterTitle: $('after-title'),
  afterBody: $('after-body'),
  askText: $('ask-text'),
  potential: $('potential'),
  potentialLabel: $('potential-label'),
  potentialValue: $('potential-value'),
  potentialUnit: $('potential-unit'),
  choices: $('choices'),
  reveal: $('reveal'),
  revealVerdict: $('reveal-verdict'),
  revealExplanation: $('reveal-explanation'),
  revealDetail: $('reveal-detail'),
  revealDetailSummary: $('reveal-detail-summary'),
  revealDetailBody: $('reveal-detail-body'),
  nextBtn: $('next-btn'),
  resultEyebrow: $('result-eyebrow'),
  resultTitle: $('result-title'),
  resultScore: $('result-score'),
  resultUnit: $('result-unit'),
  resultBest: $('result-best'),
  resultBreakdown: $('result-breakdown'),
  resultCategories: $('result-categories'),
  resultSyntax: $('result-syntax'),
  resultVerdict: $('result-verdict'),
  retryBtn: $('retry-btn'),
  reviewBtn: $('review-btn'),
  resultHomeBtn: $('result-home-btn'),
  overlay: $('overlay'),
  overlayCard: $('overlay-card'),
  floaters: $('floaters'),
};

const state = {
  boot: null,
  view: null,
  /** 'home' | 'play' | 'result' */
  screen: 'home',
  mode: 'filter',
  questionSeconds: 5,
  untimed: false,
  lang: DEFAULT_LANGUAGE,
  /** プレイ中の設定（リトライに使う） */
  session: null,
  sessionEndsAt: 0,
  questionEndsAt: 0,
  raf: 0,
  actions: Promise.resolve(),
  recorded: false,
  /** スタティックモードのゲーム実体（サーバーモードでは null） */
  localGame: null,
  serverMode: false,
  navigating: false,
  lastRoute: '#/',
  confirmOpen: false,
  /** 復習で出題する問題ID（リトライ用） */
  reviewIds: [],
  /** 一度だけ処理した正誤表示のキー */
  revealedKey: null,
  /** 結果画面の最新結果と、記録済みの結果キー（言語切替・戻る操作で二重記録しない） */
  lastResult: null,
  lastRecord: null,
  resultRecordedFor: null,
};

/* ── i18n ─────────────────────────────────────────── */

function t(key, vars) {
  return translate(state.lang, key, vars);
}

function applyLanguageMeta() {
  document.documentElement.lang = state.lang === 'en' ? 'en' : 'ja';
  document.title = t('app.title');
  const desc = document.querySelector('meta[name="description"]');
  if (desc) desc.setAttribute('content', t('meta.description'));
  const ogDesc = document.querySelector('meta[property="og:description"]');
  if (ogDesc) ogDesc.setAttribute('content', t('meta.description'));
  const twDesc = document.querySelector('meta[name="twitter:description"]');
  if (twDesc) twDesc.setAttribute('content', t('meta.description'));
  const ogTitle = document.querySelector('meta[property="og:title"]');
  if (ogTitle) ogTitle.setAttribute('content', t('app.title'));
  const twTitle = document.querySelector('meta[name="twitter:title"]');
  if (twTitle) twTitle.setAttribute('content', t('app.title'));
  el.langBtn.textContent = t('nav.language');
  el.langBtn.setAttribute('aria-label', t('nav.languageAria'));
  el.homeBtn.textContent = t('nav.home');
  el.homeBtn.setAttribute('aria-label', t('nav.homeAria'));
  el.brandBtn.setAttribute('aria-label', `${t('nav.home')} — QUERY RUSH`);
}

function toggleLanguage() {
  state.lang = state.lang === 'ja' ? 'en' : 'ja';
  saveLanguage(state.lang);
  applyLanguageMeta();
  if (state.screen === 'home') renderHome();
  else if (state.screen === 'play') {
    renderPlay(state.view, true);
    renderHud(state.view);
  } else if (state.screen === 'result' && state.lastResult) {
    renderResult(state.lastResult, true, state.lastRecord);
  }
}

/* ── バックエンド抽象 ─────────────────────────────── */

async function detectServer() {
  try {
    const res = await fetch('./api/bootstrap', { headers: { accept: 'application/json' } });
    if (!res.ok) return null;
    const data = await res.json();
    return data && data.modes ? data : null;
  } catch {
    return null;
  }
}

async function loadStatic() {
  const res = await fetch('./questions.json');
  if (!res.ok) throw new Error(t('error.questions'));
  return res.json();
}

async function api(path, body) {
  const res = await fetch(`./api${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    let message = `${path} failed: ${res.status}`;
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
    } catch {
      /* 応答がJSONでなくてもステータスだけ伝える */
    }
    throw new Error(message);
  }
  return res.json();
}

/** 全問題をIDで引ける地図（復習用） */
function allQuestionsById() {
  const map = new Map();
  const questions = state.boot.questions ?? {};
  for (const list of Object.values(questions)) {
    for (const question of list) {
      if (question && !map.has(question.id)) map.set(question.id, question);
    }
  }
  return map;
}

/** 復習で出す問題を、端末の誤答IDから組み立てる */
function buildReviewBank(ids = wrongIds()) {
  const map = allQuestionsById();
  const seen = new Set();
  const list = [];
  for (const id of ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    const question = map.get(id);
    if (question) list.push(question);
  }
  return list;
}

function modeById(id) {
  return state.boot.modes.find((mode) => mode.id === id);
}

function modeNameFor(id) {
  const mode = modeById(id);
  if (!mode) return id;
  return state.lang === 'en' ? mode.name : mode.name;
}

function modeDesc(mode) {
  return state.lang === 'en' ? mode.descriptionEn ?? mode.description : mode.description;
}

/* ── ルーティング ─────────────────────────────────── */

function parseHash() {
  const hash = window.location.hash || '#/';
  const [path, query = ''] = hash.replace(/^#/, '').split('?');
  return { path: path || '/', params: new URLSearchParams(query) };
}

function setHash(hash, { replace = false } = {}) {
  if ((window.location.hash || '#/') === hash) return;
  state.navigating = true;
  if (replace) history.replaceState(null, '', hash);
  else history.pushState(null, '', hash);
  state.navigating = false;
  state.lastRoute = hash;
}

/** ホームの選択状態をURLに反映（直接URL・リロードで再現できる） */
function syncHomeHash() {
  if (state.screen !== 'home') return;
  const params = new URLSearchParams();
  params.set('mode', state.mode);
  if (state.untimed) params.set('untimed', '1');
  else params.set('seconds', String(state.questionSeconds));
  setHash(`#/?${params.toString()}`, { replace: true });
}

function applyHomeParams(params) {
  const mode = modeById(params.get('mode'));
  if (mode) {
    state.mode = mode.id;
    state.questionSeconds = mode.questionSeconds;
  }
  const seconds = Number(params.get('seconds'));
  if (Number.isFinite(seconds) && seconds > 0) state.questionSeconds = seconds;
  state.untimed = params.get('untimed') === '1' || state.mode === 'review';
  if (state.mode === 'review') state.untimed = true;
}

function currentRouteHash() {
  if (state.screen === 'play') return '#/play';
  if (state.screen === 'result') return '#/result';
  return state.lastRoute.startsWith('#/?') ? state.lastRoute : '#/';
}

/** 画面遷移の共通入口。プレイ中の離脱は確認する */
function go(target, { replace = false, skipConfirm = false } = {}) {
  const playing = state.screen === 'play' && state.view?.status === 'playing';
  if (playing && target !== '#/play' && !skipConfirm) {
    confirmDialog(t('confirm.leave'), () => {
      abandonSession();
      setHash(target, { replace });
      applyRoute();
    });
    return;
  }
  if (playing && target === '#/play') return;
  setHash(target, { replace });
  applyRoute();
}

function applyRoute() {
  const { path, params } = parseHash();
  if (path === '/play') {
    if (state.view?.status === 'playing' && state.session) {
      showScreen('play');
      if (state.view.phase === 'answering') startTimer(state.view);
      return;
    }
    // 直接URL/リロードでプレイ中のゲームが無い → ホーム（モードを引き継ぐ）
    const mode = state.session?.mode ?? state.mode;
    const modeDef = modeById(mode);
    if (modeDef) {
      state.mode = modeDef.id;
      state.questionSeconds = state.session?.questionSeconds ?? modeDef.questionSeconds;
      state.untimed = state.session?.untimed ?? (modeDef.untimed === true);
    }
    showScreen('home');
    renderHome();
    syncHomeHash();
    return;
  }
  if (path === '/result') {
    if (state.lastResult) {
      showScreen('result');
      renderResult(state.lastResult, true, state.lastRecord);
      return;
    }
    showScreen('home');
    renderHome();
    syncHomeHash();
    return;
  }
  // ホーム
  if (state.screen === 'play' && state.view?.status === 'playing') return;
  applyHomeParams(params);
  showScreen('home');
  renderHome();
  if (!window.location.hash || window.location.hash === '#/' || window.location.hash === '#') {
    syncHomeHash();
  }
}

window.addEventListener('hashchange', () => {
  if (state.navigating) return;
  const nextHash = window.location.hash || '#/';
  const target = parseHash();
  const playing = state.screen === 'play' && state.view?.status === 'playing';
  if (playing && target.path !== '/play') {
    // ブラウザの戻る/進むでプレイから離脱しようとした場合も確認する（Issue #28）
    state.navigating = true;
    history.replaceState(null, '', '#/play');
    state.navigating = false;
    confirmDialog(t('confirm.leave'), () => {
      abandonSession();
      state.navigating = false;
      window.location.hash = nextHash;
    });
    return;
  }
  state.lastRoute = nextHash;
  applyRoute();
});

/* ── 画面の切り替え ───────────────────────────────── */

function showScreen(name) {
  const changed = state.screen !== name;
  state.screen = name;
  el.homeScreen.hidden = name !== 'home';
  el.playScreen.hidden = name !== 'play';
  el.resultScreen.hidden = name !== 'result';
  if (!changed) return;
  // 画面が変わったら見出しへフォーカスを移し、スクリーンリーダーとキーボードの
  // 現在地を新しい画面に合わせる（Issue #28 のアクセシビリティ）。
  window.scrollTo(0, 0);
  // 画面ごとのスクロール位置も先頭へ戻す（前の画面のスクロールが残ると見出しが画面外に残る）
  el.homeScreen.scrollTop = 0;
  el.playScreen.scrollTop = 0;
  el.resultScreen.scrollTop = 0;
  const target = name === 'home' ? el.homeTitle : name === 'result' ? el.resultTitle : el.playScreen;
  if (target) {
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  }
}

function abandonSession() {
  cancelAnimationFrame(state.raf);
  state.view = null;
  state.session = null;
  state.localGame = null;
  state.recorded = false;
  state.revealedKey = null;
}

/* ── ホーム ──────────────────────────────────────── */

function renderHome() {
  applyLanguageMeta();
  el.homeEyebrow.textContent = t('start.eyebrow');
  el.homeTitle.innerHTML = t('start.title');
  el.homeLead.textContent = t('start.lead');
  const stats = state.boot.stats ?? computeStatsFallback();
  el.homeStats.textContent = t('start.stats', {
    unique: stats.uniqueQuestions,
    total: stats.timedQuestions,
  });
  el.homeDialect.textContent = t('start.dialect');
  el.homeModesTitle.textContent = t('home.modes');
  el.limitLabel.textContent = t('start.limit');
  el.untimedLabel.textContent = t('start.untimed');
  el.startBtn.textContent = t('start.start');
  el.weakTitle.textContent = t('home.weakTitle');
  el.historyTitle.textContent = t('home.historyTitle');
  el.footerTitle.textContent = t('footer.related');
  el.clearBtn.textContent = t('start.clear');

  renderModePicker();
  renderSetup();
  renderWeakAndHistory();
  renderRelated();
}

function computeStatsFallback() {
  const questions = state.boot.questions ?? {};
  const base = ['filter', 'advanced', 'logic', 'aggregate', 'pipeline', 'join', 'window'];
  const unique = base.reduce((sum, id) => sum + (questions[id]?.length ?? 0), 0);
  const timed = [...base, 'reverse', 'master'].reduce(
    (sum, id) => sum + (questions[id]?.length ?? 0),
    0,
  );
  return { uniqueQuestions: unique, reverseQuestions: questions.reverse?.length ?? 0, mixedQuestions: questions.master?.length ?? unique, timedQuestions: timed };
}

function renderModePicker() {
  el.modePicker.replaceChildren();
  for (const mode of state.boot.modes) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'mode-option';
    button.dataset.mode = mode.id;
    button.dataset.tone = mode.tone;
    button.setAttribute('aria-pressed', String(mode.id === state.mode));

    const name = document.createElement('span');
    name.className = 'mode-option-name';
    name.textContent = mode.id === 'review' ? (state.lang === 'en' ? 'Review' : 'Review（復習）') : mode.name;

    const desc = document.createElement('span');
    desc.className = 'mode-option-desc';
    desc.textContent = modeDesc(mode);

    const meta = document.createElement('span');
    meta.className = 'mode-option-meta';
    if (mode.id === 'review') {
      const count = buildReviewBank().length;
      meta.textContent =
        count > 0 ? t('start.wrongCount', { count }) : t('start.reviewEmpty');
    } else {
      const best = bestFor(mode.id, mode.questionSeconds, false);
      const questionCount =
        mode.questionCount ||
        state.boot.questions?.[mode.id]?.length ||
        0;
      meta.textContent =
        t('start.count', { count: questionCount }) +
        (best !== null ? ` · ${t('start.best', { score: best })}` : '');
    }

    button.append(name, desc, meta);
    button.addEventListener('click', () => {
      state.mode = mode.id;
      const def = modeById(mode.id);
      state.questionSeconds = def?.questionSeconds ?? 5;
      state.untimed = def?.untimed === true || mode.id === 'review';
      renderModePicker();
      renderSetup();
      syncHomeHash();
      el.modePicker.querySelector(`[data-mode="${mode.id}"]`)?.focus();
    });
    el.modePicker.append(button);
  }
}

function renderSetup() {
  const mode = modeById(state.mode);
  const isReview = state.mode === 'review';
  el.setupSelected.textContent = `${mode?.name ?? state.mode} — ${mode ? modeDesc(mode) : ''}`;
  el.limitRow.hidden = isReview || state.untimed;
  el.untimedRow.hidden = isReview;
  el.untimedToggle.checked = state.untimed;
  el.untimedToggle.disabled = isReview;
  renderLimitPicker();

  if (isReview) {
    const count = buildReviewBank().length;
    el.startBtn.disabled = count === 0;
    el.startHint.textContent = count > 0 ? t('start.wrongCount', { count }) : t('start.reviewEmpty');
  } else {
    el.startBtn.disabled = false;
    el.startHint.textContent = state.untimed
      ? t('untimed.notice')
      : `${t('start.limit')}: ${state.questionSeconds}${state.lang === 'en' ? 's' : '秒'}`;
  }
}

function renderLimitPicker() {
  el.limitPicker.replaceChildren();
  const mode = modeById(state.mode);
  const base = mode?.questionSeconds ?? 5;
  const options = [...new Set([base, 3, 5, 8, 15])].sort((a, b) => a - b);
  for (const seconds of options) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'limit-option';
    button.textContent = `${seconds}${state.lang === 'en' ? 's' : '秒'}`;
    button.setAttribute('aria-pressed', String(seconds === state.questionSeconds));
    button.addEventListener('click', () => {
      state.questionSeconds = seconds;
      renderLimitPicker();
      syncHomeHash();
    });
    el.limitPicker.append(button);
  }
}

function renderWeakAndHistory() {
  // 苦手な構文タグ（#27）
  el.weakList.replaceChildren();
  const weak = weakTags(5);
  if (weak.length === 0) {
    const p = document.createElement('p');
    p.className = 'home-empty';
    p.textContent = t('weak.empty');
    el.weakList.append(p);
  } else {
    const list = document.createElement('ul');
    list.className = 'home-list';
    for (const entry of weak) {
      const li = document.createElement('li');
      li.textContent = t('weak.item', {
        tag: entry.tag,
        accuracy: Math.round(entry.accuracy * 100),
        correct: entry.correct,
        total: entry.total,
      });
      list.append(li);
    }
    el.weakList.append(list);
  }

  // 最近のプレイ
  el.historyList.replaceChildren();
  const recent = loadHistory().slice(0, 5);
  if (recent.length === 0) {
    const p = document.createElement('p');
    p.className = 'home-empty';
    p.textContent = t('home.historyEmpty');
    el.historyList.append(p);
  } else {
    const list = document.createElement('ul');
    list.className = 'home-list';
    for (const entry of recent) {
      const li = document.createElement('li');
      const accuracy = entry.answered > 0 ? Math.round((entry.correct / entry.answered) * 100) : 0;
      li.textContent = t('history.entry', {
        mode: modeNameFor(entry.mode),
        score: entry.score,
        accuracy,
      });
      list.append(li);
    }
    el.historyList.append(list);
  }
}

function renderRelated() {
  el.relatedGrid.replaceChildren();
  const labels = {
    'work.typeDuel': state.lang === 'en' ? 'Type Duel' : 'Type Duel',
    'work.algoPatterns': state.lang === 'en' ? 'Algo Patterns' : 'Algo Patterns',
    'work.sqlDetective': state.lang === 'en' ? 'SQL Detective' : 'SQL Detective',
    'work.securityVisualizer': state.lang === 'en' ? 'Security Visualizer' : 'Security Visualizer',
    'work.uiRush': 'UI Rush',
    'work.typeRush': 'Type Rush',
  };
  for (const work of RELATED) {
    const link = document.createElement('a');
    link.className = 'related-link';
    link.href = work.href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    const title = document.createElement('span');
    title.className = 'related-name';
    title.textContent = work.key.startsWith('footer.') ? t(work.key) : labels[work.key];
    const desc = document.createElement('span');
    desc.className = 'related-desc';
    desc.textContent = t(work.desc);
    link.append(title, desc);
    el.relatedGrid.append(link);
  }
}

/* ── 操作（サーバー／スタティック共通の入口） ───────── */

function resolveSessionConfig(modeId) {
  const mode = modeById(modeId);
  if (modeId === 'review') {
    return { mode: 'review', questionSeconds: 8, untimed: true, reviewIds: state.reviewIds };
  }
  return {
    mode: modeId,
    questionSeconds: state.questionSeconds,
    untimed: state.untimed === true || mode?.untimed === true,
    reviewIds: [],
  };
}

async function startGame(override) {
  const modeId = override?.mode ?? state.mode;
  const config = override
    ? { mode: modeId, questionSeconds: override.questionSeconds, untimed: override.untimed, reviewIds: override.reviewIds ?? [] }
    : resolveSessionConfig(modeId);

  if (config.mode === 'review') {
    const bank = buildReviewBank(config.reviewIds.length ? config.reviewIds : wrongIds());
    if (bank.length === 0) {
      el.startHint.textContent = t('start.reviewEmpty');
      showOverlay(errorNode(t('start.reviewEmpty')));
      return;
    }
    config.reviewIds = bank.map((q) => q.id);
  }

  state.recorded = false;
  state.revealedKey = null;

  return enqueue(async () => {
    state.session = config;
    if (state.serverMode) {
      const body = config.mode === 'review'
        ? { mode: 'review', questionIds: config.reviewIds }
        : { mode: config.mode, untimed: config.untimed === true, questionSeconds: config.questionSeconds };
      return api('/start', body);
    }
    let bank;
    if (config.mode === 'review') {
      bank = buildReviewBank(config.reviewIds);
    } else {
      bank = state.boot.questions[config.mode];
    }
    state.localGame = createGame({
      bank,
      mode: config.mode,
      questionSeconds: config.questionSeconds,
      config: state.boot.config,
      untimed: config.untimed === true,
      finite: config.mode === 'review',
      requeueWrong: config.mode === 'review',
      requeueLimit: 1,
    });
    return state.localGame.start();
  }, { start: true });
}

function submitAnswer(choiceId) {
  if (state.view?.status !== 'playing' || state.view?.phase !== 'answering') return;
  return enqueue(async () => {
    if (state.serverMode) return api('/answer', { choiceId });
    return state.localGame.answer(choiceId);
  });
}

function goNext() {
  if (state.view?.status !== 'playing' || state.view?.phase !== 'revealed') return;
  return enqueue(async () => {
    if (state.serverMode) return api('/next', {});
    return state.localGame.next();
  });
}

function finishSession() {
  if (state.view?.status !== 'playing') return;
  cancelAnimationFrame(state.raf);
  enqueue(async () => {
    if (state.serverMode) return api('/finish', {});
    return state.localGame.finish();
  });
}

/** 時間切れの確定 */
function requestTick() {
  const run = async () => {
    if (state.serverMode) return api('/tick');
    return state.localGame.tick();
  };
  run()
    .then((next) => {
      handleView(next);
      if (next.status === 'playing' && state.screen === 'play') {
        state.sessionEndsAt = performance.now() + next.remainingSessionMs;
        state.questionEndsAt = performance.now() + next.remainingQuestionMs;
        setTimeout(tick, 60);
      }
    })
    .catch(() => setTimeout(tick, 800));
}

/** 連続操作を順番に処理する */
function enqueue(task, { start = false } = {}) {
  state.actions = state.actions.then(async () => {
    try {
      const view = await task();
      if (start) {
        state.revealedKey = null;
        state.recorded = false;
        state.resultRecordedFor = null;
        state.lastRecord = null;
        setHash('#/play', { replace: false });
        showScreen('play');
      }
      handleView(view);
      if (state.screen === 'play' && (start || view.status === 'over' || view.phase === 'answering')) {
        startTimer(view);
      }
      if (view.status === 'over') startTimer(view);
    } catch (error) {
      console.error(error);
      if (state.serverMode && !start) {
        try {
          const view = await api('/state');
          handleView(view);
          startTimer(view);
        } catch {
          showOverlay(errorNode(t('error.server')));
        }
      } else {
        showOverlay(errorNode(error.message || String(error)));
      }
    }
  });
  return state.actions;
}

/* ── 描画（プレイ） ───────────────────────────────── */

function handleView(view) {
  const previous = state.view;
  state.view = view;

  if (view.status === 'over') {
    if (state.screen === 'play') {
      showResult(view);
    }
    return;
  }

  if (state.screen === 'play' || state.screen === 'home') {
    if (view.status === 'playing') showScreen('play');
    renderPlay(view, false, previous);
  }
}

function renderPlay(view, forceAll = false, previous = null) {
  if (!view) return;
  const question = view.question;
  renderHud(view);
  renderTables(view);
  renderSql(view);
  renderQMeta(view);
  renderAsk(view);
  renderChoices(view);
  renderReveal(view);
  if (previous) renderEvents(view, previous);

  // 正誤表示に入った瞬間の1回だけ記録する
  if (question && view.phase === 'revealed') {
    const key = `${question.id}|${view.answered}|${view.reveal?.outcome}`;
    if (state.revealedKey !== key) {
      state.revealedKey = key;
      recordReveal(view);
      if (forceAll) return;
      // 解説を読み始められるよう次へボタンへフォーカス（キーボード操作の維持）
      if (document.activeElement instanceof HTMLElement && document.activeElement.classList.contains('choice')) {
        el.nextBtn.focus();
      }
    }
  } else if (view.phase === 'answering') {
    state.revealedKey = null;
  }
}

/**
 * 正誤表示時の記録（#27）。
 * 誤答は「復習したい問題」に追加し、正解した問題は未復習から外す。
 */
function recordReveal(view) {
  const question = view.question;
  const outcome = view.reveal?.outcome;
  if (!question || !outcome) return;
  if (outcome === 'correct') updateWrongIds([question.id], 'remove');
  else updateWrongIds([question.id], 'add');
}

function renderHud(view) {
  el.score.textContent = String(view.score);
  el.streak.textContent = String(view.streak);
  el.correct.textContent = String(view.correct);
  const mode = modeById(view.mode);
  el.modeBadge.textContent = mode?.short ?? view.mode;
  el.modeBadge.dataset.tone = mode?.tone ?? 'wasabi';
  el.scoreLabel.textContent = t('hud.score');
  el.streakLabel.textContent = t('hud.streak');
  el.correctLabel.textContent = t('hud.correct');

  const untimed = view.untimed === true || mode?.untimed === true || view.mode === 'review';
  el.session.classList.toggle('is-untimed', untimed);
  el.endBtn.hidden = !untimed;
  el.endBtn.textContent = t('hud.end');
  el.endBtn.setAttribute('aria-label', t('hud.endTitle'));
  el.endBtn.title = t('hud.endTitle');

  if (view.queued !== null && view.queued !== undefined) {
    el.queuedBadge.hidden = false;
    el.queuedBadge.textContent = t('review.remaining', { count: view.queued });
  } else {
    el.queuedBadge.hidden = true;
  }
}

function renderSql(view) {
  const question = view.question;
  const showSql = question?.mode === 'reverse' || question?.reverseChoices === true;
  el.sqlPanel.hidden = !showSql || !question?.sql;
  if (!showSql || !question?.sql) return;
  el.sqlTitle.textContent = `${t('sql.title')} · ${question.dialect ?? 'SQLite 3'}`;
  el.sqlCode.textContent = question.sql;
}

function renderQMeta(view) {
  const question = view.question;
  el.qMeta.replaceChildren();
  if (!question) return;
  const tags = document.createElement('div');
  tags.className = 'q-tags';
  for (const tag of question.syntaxTags ?? []) {
    const chip = document.createElement('span');
    chip.className = 'q-tag';
    chip.textContent = tag;
    tags.append(chip);
  }
  const difficulty = document.createElement('span');
  difficulty.className = 'q-difficulty';
  const level = question.difficulty ?? 2;
  const diffLabelKey = `difficulty.${level}`;
  difficulty.textContent = `${t('meta.difficulty')}: ${t(diffLabelKey)}`;
  el.qMeta.append(tags, difficulty);
  el.tables.setAttribute('aria-label', `${t('table.before')} / ${t('table.after')}`);
}

function renderTables(view) {
  const question = view.question;
  if (!question) return;

  const isReverse = question.mode === 'reverse' || question.reverseChoices === true;
  // 逆方向は結果そのものが選択肢なので、正解の表を画面に出さない
  if (isReverse) {
    el.tables.hidden = true;
    return;
  }
  el.tables.hidden = false;

  const removed = new Set(question.diff?.removed ?? []);
  const kept = new Set(question.diff?.kept ?? []);

  const qMode = question.mode;
  const titles = tableTitlesFor(qMode);
  const showBefore = question.showBefore !== false;
  el.panelBefore.hidden = !showBefore;
  el.arrow.hidden = !showBefore;
  el.tables.classList.toggle('is-single', !showBefore);
  el.beforeTitle.textContent = titles.before;
  el.afterTitle.textContent = titles.after;

  if (showBefore) {
    const beforeColumns = question.beforeColumns ?? question.columns;
    const highlight = qMode === 'aggregate' || qMode === 'join' || qMode === 'window';
    el.beforeBody.replaceChildren(
      buildTable(beforeColumns, question.before, (row) =>
        highlight ? '' : removed.has(row.id) ? 'is-removed' : kept.has(row.id) ? 'is-kept' : '',
      ),
    );
  }

  // パイプラインは「何段あるか」だけを示す（段の中身は答えになるので出さない）
  if (question.stageCount > 0) {
    el.afterBody.replaceChildren(
      buildStageNote(question.stageCount),
      buildTable(question.columns, question.after, () => 'is-kept'),
    );
  } else {
    el.afterBody.replaceChildren(buildTable(question.columns, question.after, () => 'is-kept'));
  }
}

function tableTitlesFor(mode) {
  if (mode === 'aggregate') return { before: t('table.original'), after: t('table.aggregated') };
  if (mode === 'join') return { before: t('table.original'), after: t('table.joined') };
  if (mode === 'window') return { before: t('table.original'), after: t('table.windowed') };
  return { before: t('table.before'), after: t('table.after') };
}

function buildStageNote(stageCount) {
  const note = document.createElement('p');
  note.className = 'stage-note';
  note.textContent = t('stage.note', { count: stageCount - 1 });
  return note;
}

function renderAsk(view) {
  const question = view.question;
  const kind = question?.mode ?? view.mode;
  let key = 'ask.generic';
  if (kind === 'filter' || kind === 'advanced') key = 'ask.filter';
  else if (kind === 'reverse') key = 'ask.reverse';
  else if (kind === 'aggregate') key = 'ask.aggregate';
  else if (kind === 'join') key = 'ask.join';
  else if (kind === 'window') key = 'ask.window';
  el.askText.textContent = t(key);
  el.potentialLabel.textContent = view.untimed ? t('potential.labelUntimed') : t('potential.label');
  el.potentialUnit.textContent = t('potential.unit');
  if (view.untimed) {
    el.potentialValue.textContent = String(view.potential?.total ?? 0);
  }
}

function renderChoices(view) {
  const question = view.question;
  if (!question) return;

  const reveal = view.reveal;
  const answered = view.phase === 'revealed';
  const isReverse = question.mode === 'reverse' || question.reverseChoices === true;

  const fragment = document.createDocumentFragment();
  view.choices.forEach((choice, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = isReverse ? 'choice choice-table' : 'choice';
    button.dataset.choiceId = choice.id;
    button.disabled = answered;

    const key = document.createElement('span');
    key.className = 'choice-key';
    key.textContent = String(index + 1);

    if (isReverse) {
      const label = document.createElement('span');
      label.className = 'choice-label choice-table-label';
      label.textContent = t('choice.resultTable', { n: index + 1 });
      const table = buildTable(choice.columns ?? question.columns, choice.rows ?? [], () => '');
      button.append(key, label, table);
      const rowsText = (choice.rows ?? [])
        .map((row) => (choice.columns ?? question.columns).map((c) => formatCell(row[c])).join(', '))
        .join(' / ');
      button.setAttribute('aria-label', `${t('choice.resultTable', { n: index + 1 })}: ${rowsText}`);
    } else {
      const label = document.createElement('span');
      label.className = 'choice-label';
      // 長いSQLは句の区切りで改行する（Issue #18）。判定は choice.id で行う
      label.textContent = formatChoiceLabel(choice.label);
      button.append(key, label);
    }

    if (answered) {
      if (choice.id === reveal.correctId) button.classList.add('is-correct');
      else if (choice.id === reveal.selectedId) button.classList.add('is-wrong');
      else button.classList.add('is-dimmed');
    }

    button.addEventListener('click', () => submitAnswer(choice.id));
    fragment.append(button);
  });
  el.choices.replaceChildren(fragment);
  el.choices.classList.toggle('is-tables', isReverse);
}

function renderReveal(view) {
  const reveal = view.reveal;
  if (view.phase !== 'revealed' || !reveal) {
    el.reveal.hidden = true;
    return;
  }

  el.reveal.hidden = false;
  el.reveal.classList.toggle('is-correct', reveal.outcome === 'correct');
  el.reveal.classList.toggle('is-wrong', reveal.outcome !== 'correct');

  if (reveal.outcome === 'correct') {
    el.revealVerdict.textContent = t('reveal.correct', { points: reveal.gained.total });
  } else if (reveal.outcome === 'timeout') {
    el.revealVerdict.textContent = t('reveal.timeout');
  } else {
    el.revealVerdict.textContent = t('reveal.incorrect');
  }
  el.revealExplanation.textContent =
    state.lang === 'en' && reveal.explanationEn ? reveal.explanationEn : reveal.explanation;
  el.nextBtn.textContent = t('reveal.next');

  renderWrongDetail(view, reveal);
}

function renderWrongDetail(view, reveal) {
  const detail = el.revealDetail;
  const wrong = reveal.wrongDetail;

  if (!wrong || !wrong.rows) {
    detail.hidden = true;
    detail.open = false;
    return;
  }

  detail.hidden = false;
  detail.open = false;

  // 要約に理由を1行だけ出す（開かなくても原因が分かる）
  el.revealDetailSummary.textContent =
    state.lang === 'en' ? t('reveal.wrongReason') : wrong.reason ?? t('reveal.wrongDefault');

  const body = el.revealDetailBody;
  body.replaceChildren();

  const extra = new Set(wrong.extra ?? []);
  const missing = new Set(wrong.missing ?? []);
  const question = view.question;

  const caption = document.createElement('p');
  caption.className = 'reveal-detail-caption';
  caption.textContent = t('reveal.wrongCaption');
  body.append(caption);

  const previewColumns = wrong.columns ?? question.columns;
  body.append(
    buildTable(previewColumns, wrong.rows, (row) => {
      const key = row.id ?? row[previewColumns[0]];
      if (extra.has(key)) return 'is-extra';
      if (missing.has(key)) return 'is-missing';
      return 'is-kept';
    }),
  );

  const summary = document.createElement('p');
  summary.className = 'reveal-detail-diff';
  const parts = [];
  if (extra.size > 0) parts.push(t('reveal.extra', { count: extra.size }));
  if (missing.size > 0) parts.push(t('reveal.missing', { count: missing.size }));
  summary.textContent = parts.length > 0 ? parts.join(' / ') : t('reveal.same');
  body.append(summary);
}

function renderEvents(view, previous) {
  if (!previous || !view.lastEvent) return;
  const event = view.lastEvent;
  if (event === previous.lastEvent) return;
  if (previous.status !== 'playing') return;

  if (event.type === 'answer' && event.outcome === 'correct') {
    floatText(`+${event.gained.total}`, 'good');
    shake();
  } else if (event.type === 'answer' || event.type === 'timeout') {
    floatText(event.type === 'timeout' ? t('reveal.timeout') : t('reveal.incorrect'), 'bad');
  }
}

/* ── 部品 ────────────────────────────────────────── */

function buildTable(columns, rows, classOf) {
  const table = document.createElement('table');
  table.className = 'data-table';

  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');
  for (const column of columns) {
    const th = document.createElement('th');
    th.textContent = column;
    headRow.append(th);
  }
  thead.append(headRow);
  table.append(thead);

  const tbody = document.createElement('tbody');
  for (const row of rows) {
    const tr = document.createElement('tr');
    const extra = classOf(row);
    if (extra) tr.className = extra;
    for (const column of columns) {
      const td = document.createElement('td');
      const value = row[column];
      td.textContent = formatCell(value);
      if (typeof value === 'number') td.className = 'num';
      if (value === null) td.classList.add('is-null');
      tr.append(td);
    }
    tbody.append(tr);
  }
  table.append(tbody);
  return table;
}

function formatCell(value) {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'number') return value.toLocaleString(state.lang === 'en' ? 'en-US' : 'ja-JP');
  return String(value);
}

function floatText(text, kind) {
  const node = document.createElement('div');
  node.className = `floater is-${kind}`;
  node.textContent = text;
  node.style.left = '50%';
  node.style.top = '42%';
  el.floaters.append(node);
  setTimeout(() => node.remove(), 950);
}

function shake() {
  el.app.classList.remove('is-shake');
  void el.app.offsetWidth;
  el.app.classList.add('is-shake');
}

/* ── オーバーレイ（確認・エラー） ─────────────────── */

function showOverlay(content) {
  el.overlayCard.replaceChildren(content);
  el.overlay.hidden = false;
}

function hideOverlay() {
  el.overlay.hidden = true;
  state.confirmOpen = false;
}

function errorNode(message) {
  const wrap = document.createElement('div');
  const p = document.createElement('p');
  p.className = 'overlay-lead';
  p.textContent = message;
  const actions = document.createElement('div');
  actions.className = 'overlay-actions';
  const ok = document.createElement('button');
  ok.type = 'button';
  ok.className = 'btn btn-next';
  ok.textContent = state.lang === 'en' ? 'OK' : 'OK';
  ok.addEventListener('click', hideOverlay);
  actions.append(ok);
  wrap.append(p, actions);
  return wrap;
}

function confirmDialog(message, onYes, { yesLabel = t('confirm.leaveYes'), noLabel = t('confirm.leaveNo') } = {}) {
  state.confirmOpen = true;
  const wrap = document.createElement('div');
  const p = document.createElement('p');
  p.className = 'overlay-lead';
  p.textContent = message;
  const actions = document.createElement('div');
  actions.className = 'overlay-actions';
  const yes = document.createElement('button');
  yes.type = 'button';
  yes.className = 'btn btn-next';
  yes.id = 'confirm-yes';
  yes.textContent = yesLabel;
  const no = document.createElement('button');
  no.type = 'button';
  no.className = 'btn btn-ghost';
  no.id = 'confirm-no';
  no.textContent = noLabel;
  yes.addEventListener('click', () => {
    hideOverlay();
    onYes();
  });
  no.addEventListener('click', () => {
    hideOverlay();
  });
  actions.append(yes, no);
  wrap.append(p, actions);
  showOverlay(wrap);
  no.focus();
}

/* ── 結果画面 ────────────────────────────────────── */

function showResult(view) {
  cancelAnimationFrame(state.raf);
  hideOverlay();
  state.lastResult = view;
  state.recorded = true;

  const config = state.session ?? resolveSessionConfig(view.mode);
  let record = null;
  if (!state.resultRecordedFor || state.resultRecordedFor !== resultKey(view)) {
    state.resultRecordedFor = resultKey(view);
    record = recordResult({
      mode: view.mode,
      questionSeconds: config.questionSeconds ?? 8,
      score: view.score,
      correct: view.correct,
      misses: view.misses,
      maxStreak: view.maxStreak,
      answered: view.answered,
      bySyntaxTag: view.bySyntaxTag ?? {},
      wrongIds: [],
      untimed: view.untimed === true || config.untimed === true || view.mode === 'review',
    });
  }

  setHash('#/result', { replace: true });
  showScreen('result');
  renderResult(view, true, record);
}

function resultKey(view) {
  return `${view.mode}|${view.answered}|${view.score}|${view.correct}|${view.misses}`;
}

function renderResult(view, force = false, record = null) {
  if (!view) return;
  applyLanguageMeta();
  const config = state.session ?? resolveSessionConfig(view.mode);
  const untimed = view.untimed === true || config.untimed === true || view.mode === 'review';
  const accuracy = view.answered === 0 ? 0 : Math.round((view.correct / view.answered) * 100);

  el.resultEyebrow.textContent = untimed ? t('result.eyebrowUntimed') : t('result.eyebrow');
  el.resultTitle.textContent = t('result.title');
  el.resultUnit.textContent = t('result.score');
  el.resultScore.textContent = view.score.toLocaleString(state.lang === 'en' ? 'en-US' : 'ja-JP');

  let bestText = '';
  let bestClass = '';
  if (record) {
    if (record.isBest) {
      bestClass = 'is-best';
      bestText = record.previousBest === null
        ? t('result.bestFirst')
        : t('result.best', { previous: record.previousBest });
    } else if (record.average !== null) {
      const diff = view.score - record.average;
      bestText = t('result.average', { average: record.average, diff: `${diff >= 0 ? '+' : ''}${diff}` });
    }
  }
  el.resultBest.textContent = bestText;
  el.resultBest.className = `record-line ${bestClass}`.trim();

  el.resultBreakdown.innerHTML = '';
  const stats = [
    ['result.correct', view.correct],
    ['result.misses', view.misses],
    ['result.maxStreak', view.maxStreak],
    ['result.accuracy', `${accuracy}%`],
  ];
  for (const [key, value] of stats) {
    const div = document.createElement('div');
    const dt = document.createElement('dt');
    dt.textContent = t(key);
    const dd = document.createElement('dd');
    dd.textContent = String(value);
    div.append(dt, dd);
    el.resultBreakdown.append(div);
  }

  renderResultCategories(view);
  renderResultSyntax(view);

  el.resultVerdict.textContent = verdict(view, accuracy);

  el.retryBtn.textContent = t('result.retry');
  el.reviewBtn.textContent = t('result.review');
  el.resultHomeBtn.textContent = t('result.home');
  const misses = buildReviewBank().length;
  el.reviewBtn.disabled = misses === 0;
  el.reviewBtn.title = misses === 0 ? t('result.reviewEmpty') : '';
  el.resultScreen.querySelector('.overlay-actions').dataset.mode = view.mode;
}

function renderResultCategories(view) {
  el.resultCategories.replaceChildren();
  const categories = Object.entries(view.byCategory ?? {});
  if (categories.length <= 1) return;
  const title = document.createElement('p');
  title.className = 'result-subtitle';
  title.textContent = t('result.byCategory');
  const dl = document.createElement('dl');
  dl.className = 'breakdown breakdown-category';
  for (const [name, stat] of categories) {
    const div = document.createElement('div');
    const dt = document.createElement('dt');
    dt.textContent = name;
    const dd = document.createElement('dd');
    dd.textContent = `${stat.correct}/${stat.total}`;
    div.append(dt, dd);
    dl.append(div);
  }
  el.resultCategories.append(title, dl);
}

function renderResultSyntax(view) {
  el.resultSyntax.replaceChildren();
  const tags = Object.entries(view.bySyntaxTag ?? {});
  const title = document.createElement('p');
  title.className = 'result-subtitle';
  title.textContent = t('result.bySyntax');
  el.resultSyntax.append(title);
  if (tags.length === 0) {
    const p = document.createElement('p');
    p.className = 'home-empty';
    p.textContent = t('result.noSyntax');
    el.resultSyntax.append(p);
    return;
  }
  const dl = document.createElement('dl');
  dl.className = 'breakdown breakdown-syntax';
  for (const [tag, stat] of tags) {
    const div = document.createElement('div');
    const dt = document.createElement('dt');
    dt.textContent = tag;
    const rate = stat.total > 0 ? Math.round((stat.correct / stat.total) * 100) : 0;
    const dd = document.createElement('dd');
    dd.textContent = `${stat.correct}/${stat.total} (${rate}%)`;
    div.append(dt, dd);
    dl.append(div);
  }
  el.resultSyntax.append(dl);
}

function verdict(view, accuracy) {
  if (view.answered === 0) return t('verdict.empty');
  if (accuracy >= 90 && view.maxStreak >= 8) return t('verdict.great');
  if (accuracy >= 90) return t('verdict.accurate');
  if (view.maxStreak >= 5) return t('verdict.streak');
  if (accuracy >= 60) return t('verdict.mid');
  return t('verdict.low');
}

/* ── タイマー ────────────────────────────────────── */

function startTimer(view) {
  state.sessionEndsAt = performance.now() + (view.remainingSessionMs ?? 0);
  state.questionEndsAt = performance.now() + (view.remainingQuestionMs ?? 0);
  cancelAnimationFrame(state.raf);
  tick();
}

function tick() {
  const view = state.view;
  if (!view || state.screen !== 'play') return;

  const playing = view.status === 'playing';
  const paused = view.phase === 'revealed';
  const untimed = view.untimed === true || view.mode === 'review';

  const sessionRemaining = untimed
    ? view.remainingSessionMs
    : playing && !paused
      ? Math.max(0, state.sessionEndsAt - performance.now())
      : view.remainingSessionMs;
  const sessionRatio = Math.max(0, Math.min(1, sessionRemaining / view.sessionMs));

  if (untimed) {
    el.sessionFill.style.width = '100%';
    el.sessionFill.style.opacity = '0.25';
    el.sessionText.textContent = t('hud.untimed');
    el.session.classList.remove('is-urgent');
    el.session.classList.add('is-untimed');
  } else {
    el.sessionFill.style.opacity = '';
    el.sessionText.textContent = (sessionRemaining / 1000).toFixed(1);
    el.session.classList.toggle('is-urgent', sessionRemaining <= 10_000);
    el.session.classList.remove('is-untimed');
  }
  el.session.classList.toggle('is-paused', paused);

  if (playing && view.phase === 'answering') {
    if (!untimed) {
      const questionRemaining = Math.max(0, state.questionEndsAt - performance.now());
      const ratio = Math.max(0, Math.min(1, questionRemaining / view.questionLimitMs));
      const speed = Math.round(state.boot.config.speedBonusMax * ratio);
      const streakBonus = Math.min(view.streak * state.boot.config.streakStep, state.boot.config.streakBonusMax);
      el.potentialValue.textContent = String(state.boot.config.basePoints + speed + streakBonus);
      el.potential.classList.toggle('is-low', ratio < 0.34);
      if (questionRemaining <= 0) {
        requestTick();
        return;
      }
    } else {
      el.potentialValue.textContent = String(view.potential?.total ?? 0);
      el.potential.classList.remove('is-low');
    }
  }

  if (playing && !paused && !untimed && sessionRemaining <= 0) {
    requestTick();
    return;
  }

  if (playing) state.raf = requestAnimationFrame(tick);
}

/* ── 起動 ────────────────────────────────────────── */

async function boot() {
  const savedLang = loadLanguage();
  if (savedLang && LANGUAGES.includes(savedLang)) state.lang = savedLang;

  const serverBoot = await detectServer();
  if (serverBoot) {
    state.serverMode = true;
    state.boot = serverBoot;
    // 復習用の問題一覧（ID引き）は別ルートから取得する（Issue #27）
    const questionsData = await api('/questions');
    state.boot.questions = questionsData.questions;
  } else {
    state.serverMode = false;
    const data = await loadStatic();
    state.boot = {
      config: data.config,
      modes: data.modes,
      questions: data.questions,
      stats: data.stats,
      state: {
        status: 'idle', mode: 'filter', phase: 'answering', score: 0, correct: 0, misses: 0,
        streak: 0, maxStreak: 0, answered: 0, remainingSessionMs: data.config.timeAttackSeconds * 1000,
        sessionMs: data.config.timeAttackSeconds * 1000, questionLimitMs: 5000, remainingQuestionMs: 5000,
        question: null, choices: [], reveal: null, byCategory: {}, bySyntaxTag: {}, lastEvent: null,
      },
    };
  }

  const defaultMode = state.boot.modes[0]?.id ?? 'filter';
  state.mode = defaultMode;
  state.questionSeconds = modeById(defaultMode)?.questionSeconds ?? 5;
  applyLanguageMeta();

  el.nextBtn.addEventListener('click', goNext);
  el.endBtn.addEventListener('click', finishSession);
  el.brandBtn.addEventListener('click', () => go('#/'));
  el.homeBtn.addEventListener('click', () => go('#/'));
  el.langBtn.addEventListener('click', toggleLanguage);

  el.untimedToggle.addEventListener('change', () => {
    state.untimed = el.untimedToggle.checked;
    renderSetup();
    syncHomeHash();
  });

  el.startBtn.addEventListener('click', () => startGame());
  el.clearBtn.addEventListener('click', () => {
    confirmDialog(t('confirm.clear'), () => {
      clearRecords();
      renderHome();
    }, { yesLabel: t('confirm.clearYes'), noLabel: t('confirm.no') });
  });

  el.retryBtn.addEventListener('click', () => {
    const modeId = state.lastResult?.mode ?? state.session?.mode ?? state.mode;
    const modeDef = modeById(modeId);
    const fallback = resolveSessionConfig(modeId);
    const session = state.session ?? fallback;
    const questionSeconds = session?.questionSeconds ?? modeDef?.questionSeconds ?? 8;
    const untimed = state.lastResult?.untimed === true
      || session?.untimed === true
      || modeDef?.untimed === true
      || modeDef?.kind === 'review'
      || modeId === 'review';
    startGame({
      mode: modeId,
      questionSeconds,
      untimed,
      reviewIds: modeId === 'review' ? buildReviewBank().map((q) => q.id) : [],
    });
  });
  el.reviewBtn.addEventListener('click', () => {
    const ids = buildReviewBank().map((q) => q.id);
    if (ids.length === 0) return;
    state.reviewIds = ids;
    state.mode = 'review';
    state.untimed = true;
    startGame({ mode: 'review', questionSeconds: 8, untimed: true, reviewIds: ids });
  });
  el.resultHomeBtn.addEventListener('click', () => go('#/'));
  el.resultScreen.addEventListener('focusin', () => {});

  window.addEventListener('keydown', (event) => {
    const target = event.target;
    const isFormField = target instanceof Element && target.closest('input, textarea, select');
    if (event.repeat || isFormField) return;

    if (state.confirmOpen) {
      if (event.key === 'Escape') {
        event.preventDefault();
        hideOverlay();
      }
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      if (state.overlay.hidden === false) {
        el.overlayCard.querySelector('.btn')?.click();
        return;
      }
      if (state.screen === 'play' && state.view?.status === 'playing' && state.view?.phase === 'revealed') {
        goNext();
      } else if (state.screen === 'result') {
        el.retryBtn.click();
      } else if (state.screen === 'home' && !el.startBtn.disabled) {
        el.startBtn.click();
      }
      return;
    }

    if (state.screen === 'play' && state.view?.status === 'playing' && state.view?.phase === 'answering') {
      const index = Number(event.key) - 1;
      if (Number.isInteger(index) && index >= 0 && index < state.boot.config.choiceCount) {
        const choice = state.view.choices?.[index];
        if (choice) {
          event.preventDefault();
          submitAnswer(choice.id);
        }
      }
    }
  });

  // 初回ルート適用（戻る/進む/直接URL/リロード）
  const initial = parseHash();
  if (initial.path === '/result' && state.serverMode && state.boot.state?.status === 'over') {
    // サーバーに結果が残っていれば結果画面を復元
    state.lastResult = state.boot.state;
    showScreen('result');
    renderResult(state.boot.state, true);
    return;
  }
  applyRoute();

  // サーバーモードでプレイ中の状態が残っている（リロード時）
  if (state.serverMode && state.boot.state?.status === 'playing') {
    state.session = resolveSessionConfig(state.boot.state.mode);
    state.session.mode = state.boot.state.mode;
    state.session.untimed = state.boot.state.untimed === true || state.boot.state.mode === 'review';
    state.revealedKey = null;
    showScreen('play');
    setHash('#/play', { replace: true });
    handleView(state.boot.state);
    startTimer(state.boot.state);
  }
}

boot().catch((error) => {
  console.error(error);
  showOverlay(errorNode(t('error.boot', { message: error.message })));
});
