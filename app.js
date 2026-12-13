const DATA_URL = "./data/words.json";
const BASE_POINTS = { 1: 10, 2: 20, 3: 40, 4: 70, 5: 110, 6: 160, 7: 250 };
const BEST_KEY = "rareKanjiBestScore";
const STATS_KEY = "rareKanjiStatsV2";
const GENRES = ["動物", "植物", "食べ物", "自然", "身体", "生活", "文化", "社会", "言葉・抽象", "その他"];
const NORMAL_QUESTION_SECONDS = 15;
const MANUAL_GENRES = {
  "百舌": ["動物"], "山葵": ["植物", "食べ物"], "齟齬": ["言葉・抽象"], "慟哭": ["言葉・抽象"],
  "躑躅": ["植物"], "魑魅魍魎": ["文化", "言葉・抽象"], "蛞蝓": ["動物"], "蟷螂": ["動物"],
  "蟋蟀": ["動物"], "鴛鴦": ["動物"], "海月": ["動物"], "蝸牛": ["動物"], "蚯蚓": ["動物"],
  "百足": ["動物"], "木菟": ["動物"], "土竜": ["動物"], "雀斑": ["身体"], "顰蹙": ["言葉・抽象"],
  "逡巡": ["言葉・抽象"], "杜撰": ["言葉・抽象"], "慇懃": ["言葉・抽象"], "斟酌": ["言葉・抽象"],
  "諧謔": ["言葉・抽象"], "憔悴": ["身体"], "懊悩": ["言葉・抽象"], "矜持": ["言葉・抽象"],
  "蹂躙": ["社会"], "膠着": ["言葉・抽象"], "罹患": ["身体"], "叱咤": ["言葉・抽象"],
  "迂闊": ["言葉・抽象"], "轟音": ["自然"], "竜胆": ["植物"], "鬱屈": ["言葉・抽象"],
  "遁走": ["社会"], "些細": ["言葉・抽象"]
};
const GENRE_RULES = [
  ["動物", /動物|鳥|魚|昆虫|虫|哺乳|爬虫|両生|獣|鳥類|魚類|虫類/],
  ["植物", /植物|草木|樹木|花|野菜|果実|農業|園芸/],
  ["食べ物", /食|料理|食品|味覚|飲食|菓子|酒|調味/],
  ["自然", /自然|気象|天候|地理|地形|鉱物|天文|水文|災害/],
  ["身体", /身体|医学|生理|病|人体|感覚/],
  ["生活", /生活|道具|建築|土木|衣服|工芸|船舶|技術|移動|住居/],
  ["文化", /文化|芸術|文学|宗教|歴史|芸能|礼法|美術|出版|趣味|仏教/],
  ["社会", /社会|法律|経済|軍事|政治|仕事|職業|教育|集団|制度|人物/],
  ["言葉・抽象", /言語|抽象|論理|数学|学術|思想|心理|感情|性格|状態|性質|評価|行為|態度|能力|数量|関係|表現|知識|時間|美意識|運動|視覚|倫理|比喩|勝負|努力|推測|議論|事柄/]
];
const $ = (id) => document.getElementById(id);
const screens = ["start-screen", "game-screen", "result-screen"];
let questionBank = [];
let remainingQuestions = [];
let current = null;
let score = 0;
let combo = 0;
let best = 0;
let answered = 0;
let attempted = 0;
let locked = false;
let mode = "normal";
let timeLimit = 60;
let timeLeft = 60;
let timerId = null;
let questionTimeout = null;
let animationFrameId = null;
let gameDeadline = 0;
let questionDeadline = 0;
let currentShownAt = 0;
let devDifficulty = null;
let devType = "all";
let startedAt = 0;
let targetDifficulty = 3;
let selectedGenres = [...GENRES];
let sessionGenres = [];
let stats = loadStats();

function loadStats() {
  try {
    const saved = JSON.parse(localStorage.getItem(STATS_KEY) || "{}");
    return {
      attempts: Number(saved.attempts || 0),
      correct: Number(saved.correct || 0),
      totalAnswerMs: Number(saved.totalAnswerMs || 0),
      fastestMs: Number(saved.fastestMs || 0),
      byGenre: saved.byGenre && typeof saved.byGenre === "object" ? saved.byGenre : {}
    };
  } catch { return { attempts: 0, correct: 0, totalAnswerMs: 0, fastestMs: 0, byGenre: {} }; }
}
function saveStats() { localStorage.setItem(STATS_KEY, JSON.stringify(stats)); }
function showScreen(id) { screens.forEach((screen) => { $(screen).hidden = screen !== id; }); }
function normalizeReading(value) {
  return value.trim().normalize("NFKC")
    .replace(/[ァ-ヶ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60))
    .replace(/[\s　・]/g, "");
}
function shuffle(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
function inferGenres(item) {
  if (MANUAL_GENRES[item.written]) return MANUAL_GENRES[item.written];
  const source = `${item.category || ""} ${item.meaning || ""} ${item.written || ""}`;
  const found = GENRE_RULES.filter(([, rule]) => rule.test(source)).map(([genre]) => genre);
  return found.length ? [...new Set(found)] : ["その他"];
}
function partsFor(item) { return item.parts || [{ text: item.written }]; }
function renderQuestion(item) {
  const host = $("question");
  host.replaceChildren();
  for (const part of partsFor(item)) {
    if (part.text !== undefined) host.append(document.createTextNode(part.text));
    else if (part.glyphId) {
      const img = document.createElement("img");
      img.className = "glyph";
      img.alt = part.alt || "登録字形";
      img.src = `./assets/glyphs/${encodeURIComponent(part.glyphId)}.svg`;
      img.onerror = () => img.replaceWith(document.createTextNode(`〔字形:${part.glyphId}〕`));
      host.append(img);
    }
  }
}
async function loadQuestions() {
  const response = await fetch(DATA_URL);
  if (!response.ok) throw new Error("問題データを読み込めませんでした。");
  const data = await response.json();
  return data.filter((item) => {
    if (item.enabled === false || !item.reading) return false;
    if (item.kind === "character") return item.standaloneVerified === true && Boolean(item.source);
    if (item.kind !== "word") return false;
    const writtenLength = item.written ? Array.from(item.written).length : 0;
    return writtenLength >= 2 || Array.isArray(item.parts);
  }).map((item) => ({ ...item, genres: inferGenres(item) }));
}
function updateHud() {
  $("score").textContent = score.toLocaleString("ja-JP");
  $("combo").textContent = combo;
  $("best").textContent = best.toLocaleString("ja-JP");
}
function setTimerDisplay(now = performance.now()) {
  if (mode === "timed") {
    const remaining = Math.max(0, (gameDeadline - now) / 1000);
    timeLeft = Math.ceil(remaining);
    const minutes = Math.floor(timeLeft / 60);
    const seconds = timeLeft % 60;
    $("timer").textContent = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
    $("timer").classList.toggle("urgent", remaining <= 10);
    $("time-progress-fill").style.width = `${Math.max(0, remaining / timeLimit * 100)}%`;
    if (remaining <= 0) { endGame("時間終了"); return; }
  } else if (mode === "normal" && questionDeadline && !locked) {
    const remaining = Math.max(0, (questionDeadline - now) / 1000);
    $("question-timer").textContent = `${remaining.toFixed(1)}秒`;
    $("question-timer").classList.toggle("urgent", remaining <= 5);
    $("time-progress-fill").style.width = `${Math.max(0, remaining / NORMAL_QUESTION_SECONDS * 100)}%`;
    if (remaining <= 0) { handleQuestionTimeout(); return; }
  }
  animationFrameId = requestAnimationFrame(setTimerDisplay);
}

function startTimerAnimation() {
  if (animationFrameId) cancelAnimationFrame(animationFrameId);
  animationFrameId = requestAnimationFrame(setTimerDisplay);
}

function stopTimerAnimation() {
  if (animationFrameId) cancelAnimationFrame(animationFrameId);
  animationFrameId = null;
}

function chooseNormalQuestion() {
  if (!remainingQuestions.length) remainingQuestions = shuffle([...sessionGenres]);
  const weights = remainingQuestions.map((item) => Math.exp(-0.92 * Math.abs((Number(item.difficulty) || 3) - targetDifficulty)));
  const total = weights.reduce((a, b) => a + b, 0);
  let needle = Math.random() * total;
  let index = 0;
  for (; index < weights.length - 1; index++) { needle -= weights[index]; if (needle <= 0) break; }
  return remainingQuestions.splice(index, 1)[0];
}
function chooseRandomQuestion() {
  if (!remainingQuestions.length) remainingQuestions = shuffle([...sessionGenres]);
  return remainingQuestions.pop();
}
function nextQuestion() {
  if (mode === "timed" && timeLeft <= 0) return endGame("時間終了");
  if (!sessionGenres.length) return endGame("この条件に合う問題がありません。");
  if (questionTimeout) { clearTimeout(questionTimeout); questionTimeout = null; }
  current = mode === "normal" ? chooseNormalQuestion() : chooseRandomQuestion();
  locked = false;
  renderQuestion(current);
  const input = $("answer");
  input.value = "";
  input.disabled = false;
  $("feedback").textContent = "";
  $("feedback").className = "feedback";
  currentShownAt = Date.now();
  questionDeadline = mode === "normal" ? performance.now() + NORMAL_QUESTION_SECONDS * 1000 : 0;
  $("question-timer").hidden = mode !== "normal";
  $("timer").hidden = mode !== "timed";
  $("time-progress").hidden = false;
  if (mode === "normal") $("question-timer").textContent = `${NORMAL_QUESTION_SECONDS.toFixed(1)}秒`;
  updateHud();
  startTimerAnimation();
  // Mobile keyboards are not opened automatically; desktop typing works without clicking.
  requestAnimationFrame(() => { if (!input.disabled && !$("game-screen").hidden && window.matchMedia("(pointer: fine)").matches) input.focus({ preventScroll: true }); });
}

function selectedMode() { return document.querySelector('input[name="mode"]:checked')?.value || "normal"; }
function readSettings() {
  mode = selectedMode();
  timeLimit = Number($("time-limit").value) || 60;
  selectedGenres = [...document.querySelectorAll('#genre-options input:checked')].map((input) => input.value);
}
function startGame() {
  readSettings();
  sessionGenres = questionBank.filter((item) => item.genres.some((genre) => selectedGenres.includes(genre)) && matchesDevFilters(item));
  if (!selectedGenres.length) { $("genre-count").textContent = "ジャンルを1つ以上選んでください。"; return; }
  if (!sessionGenres.length) { $("genre-count").textContent = "選択したジャンルには、まだ出題できる問題がありません。"; return; }
  if (timerId) clearInterval(timerId);
  stopTimerAnimation();
  if (questionTimeout) clearTimeout(questionTimeout);
  score = 0; combo = 0; answered = 0; attempted = 0; locked = false;
  targetDifficulty = 3;
  remainingQuestions = shuffle([...sessionGenres]);
  timeLeft = timeLimit;
  startedAt = Date.now();
  gameDeadline = performance.now() + timeLimit * 1000;
  best = Number(localStorage.getItem(mode === "normal" ? BEST_KEY : `rareKanjiTimedBest_${timeLimit}`) || 0);
  $("mode-caption").textContent = mode === "normal" ? "通常モード" : `タイムアタック ／ ${timeLimit}秒`;
  $("timer").hidden = mode !== "timed";
  $("question-timer").hidden = mode !== "normal";
  $("time-progress").hidden = false;
  $("time-progress-fill").style.width = "100%";
  showScreen("game-screen");
  updateHud();
  nextQuestion();
}
function updateStats(item, correct, elapsed) {
  stats.attempts += 1;
  if (correct) stats.correct += 1;
  stats.totalAnswerMs += elapsed;
  if (correct && (!stats.fastestMs || elapsed < stats.fastestMs)) stats.fastestMs = elapsed;
  for (const genre of item.genres) {
    if (!stats.byGenre[genre]) stats.byGenre[genre] = { attempts: 0, correct: 0 };
    stats.byGenre[genre].attempts += 1;
    if (correct) stats.byGenre[genre].correct += 1;
  }
  saveStats();
}
function updateBest() {
  if (score > best) {
    best = score;
    const key = mode === "normal" ? BEST_KEY : `rareKanjiTimedBest_${timeLimit}`;
    localStorage.setItem(key, String(best));
  }
}
function endGame(reason) {
  stopTimerAnimation();
  if (timerId) { clearInterval(timerId); timerId = null; }
  if (questionTimeout) { clearTimeout(questionTimeout); questionTimeout = null; }
  updateBest();
  $("final-score").textContent = score.toLocaleString("ja-JP");
  $("result-title").textContent = mode === "timed" ? "時間終了" : "挑戦終了";
  const accuracy = attempted ? Math.round(answered / attempted * 100) : 0;
  const elapsedSec = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
  const modeBest = mode === "normal" ? "通常モード" : `${timeLimit}秒タイムアタック`;
  $("result-detail").innerHTML = `<strong>${reason}</strong><br>正解 ${answered}問 ／ 回答 ${attempted}問 ／ 正答率 ${accuracy}%<br>プレイ時間 ${elapsedSec}秒<br>${modeBest}の自己ベスト：${best.toLocaleString("ja-JP")}点`;
  showScreen("result-screen");
}
function handleQuestionTimeout() {
  if (locked || !current || mode !== "normal") return;
  locked = true;
  const input = $("answer");
  input.disabled = true;
  attempted += 1;
  const elapsed = Math.max(0, Date.now() - currentShownAt);
  updateStats(current, false, elapsed);
  combo = 0;
  $("feedback").textContent = `時間切れ　正解は「${current.reading}」`;
  $("feedback").className = "feedback wrong";
  updateHud();
  questionTimeout = window.setTimeout(() => endGame("制限時間内に回答できませんでした。"), 900);
}

function isCjkExtensionCodePoint(cp) {
  return (cp >= 0x3400 && cp <= 0x4DBF) ||
    (cp >= 0x20000 && cp <= 0x323AF) ||
    (cp >= 0x2F800 && cp <= 0x2FA1F);
}

function hasCjkExtension(item) {
  const candidates = [item.written || "", item.unicode || "", item.codePoint || ""];
  for (const part of item.parts || []) candidates.push(part.text || "", part.unicode || "", part.codePoint || "");
  return candidates.some(value => {
    const text = String(value);
    const explicit = text.match(/^U\+([0-9A-F]{4,6})$/i);
    if (explicit) return isCjkExtensionCodePoint(parseInt(explicit[1], 16));
    return [...text].some(ch => isCjkExtensionCodePoint(ch.codePointAt(0)));
  });
}

function matchesDevFilters(item) {
  if (devDifficulty !== null && Number(item.difficulty) !== devDifficulty) return false;
  if (devType === "character" && item.kind !== "character") return false;
  if (devType === "extended" && !hasCjkExtension(item)) return false;
  return true;
}

function runDeveloperCommand(command) {
  const [name, value] = command.trim().split(/\s+/, 2);
  if (name === "/difficulty") {
    if (value === "all") devDifficulty = null;
    else if (/^[1-7]$/.test(value || "")) devDifficulty = Number(value);
    else { $("feedback").textContent = "使い方：/difficulty 1〜7 または /difficulty all"; return true; }
  } else if (name === "/type") {
    if (["all", "character", "extended"].includes(value)) devType = value;
    else { $("feedback").textContent = "使い方：/type all・character・extended"; return true; }
  } else if (name === "/source") {
    $("feedback").textContent = current?.source ? `出典：${current.source}` : "この問題には出典情報がありません。";
    return true;
  } else if (name === "/filters") {
    $("feedback").textContent = `開発フィルター：難易度=${devDifficulty ?? "全て"}／種類=${devType}`;
    return true;
  } else {
    $("feedback").textContent = "開発コマンド：/difficulty 1〜7・all、/type character・extended・all、/source、/filters";
    return true;
  }
  const filtered = questionBank.filter(item => item.genres.some(genre => selectedGenres.includes(genre)) && matchesDevFilters(item));
  if (!filtered.length) {
    $("feedback").textContent = "この条件に合う問題はデータ内にありません。フィルターは維持しています。";
    return true;
  }
  sessionGenres = filtered;
  remainingQuestions = shuffle([...sessionGenres]);
  $("feedback").textContent = `開発フィルター適用：${filtered.length}問`;
  nextQuestion();
  return true;
}

function acceptAnswer(event) {
  event.preventDefault();
  if (locked || !current) return;
  const input = $("answer");
  if (input.value.trim().startsWith("/")) { const command = input.value.trim(); input.value = ""; runDeveloperCommand(command); return; }
  const given = normalizeReading(input.value);
  const expected = normalizeReading(current.reading);
  if (!given) return;
  locked = true;
  input.disabled = true;
  if (mode === "normal") { questionDeadline = 0; $("question-timer").textContent = ""; stopTimerAnimation(); }
  const elapsed = Math.max(0, Date.now() - (currentShownAt || Date.now()));
  const correct = given === expected;
  attempted += 1;
  updateStats(current, correct, elapsed);
  if (correct) {
    combo += 1;
    answered += 1;
    const multiplier = 1 + Math.floor((combo - 1) / 5) * 0.25;
    const earned = Math.round((BASE_POINTS[current.difficulty] || 10) * multiplier);
    score += earned;
    updateBest();
    if (mode === "normal" && answered % 3 === 0) targetDifficulty = Math.min(7, targetDifficulty + 1);
    $("feedback").textContent = `正解　+${earned}点`;
    $("feedback").className = "feedback correct";
  } else {
    combo = 0;
    $("feedback").textContent = `正解は「${current.reading}」`;
    $("feedback").className = "feedback wrong";
  }
  updateHud();
  if (mode === "normal" && !correct) {
    questionTimeout = window.setTimeout(() => endGame("読みを間違えました。"), 1000);
  } else {
    questionTimeout = window.setTimeout(() => {
      if (mode === "timed" && timeLeft <= 0) endGame("時間終了");
      else nextQuestion();
    }, correct ? 430 : 650);
  }
}
function renderGenreTotals() {
  document.querySelectorAll('#genre-options .genre-chip').forEach((label) => {
    const input = label.querySelector('input');
    const count = questionBank.filter((item) => item.genres.includes(input.value)).length;
    let total = label.querySelector('.genre-total');
    if (!total) {
      total = document.createElement('small');
      total.className = 'genre-total';
      label.querySelector('span').append(total);
    }
    total.textContent = String(count);
    if (count === 0) { input.checked = false; input.disabled = true; label.classList.add('unavailable'); }
  });
  updateGenreCount();
}
function updateGenreCount() {
  const checked = [...document.querySelectorAll('#genre-options input:checked')];
  const total = document.querySelectorAll('#genre-options input').length;
  $("genre-count").textContent = checked.length === total ? "全ジャンルを出題" : `${checked.length}ジャンルを選択中`;
}
function updateStatsSummary() {
  const rate = stats.attempts ? Math.round(stats.correct / stats.attempts * 100) : 0;
  const avg = stats.attempts ? (stats.totalAnswerMs / stats.attempts / 1000).toFixed(1) : "—";
  const genreRows = Object.entries(stats.byGenre)
    .filter(([, value]) => value.attempts >= 2)
    .sort((a, b) => (b[1].correct / b[1].attempts) - (a[1].correct / a[1].attempts))
    .slice(0, 4)
    .map(([genre, value]) => `${genre} ${Math.round(value.correct / value.attempts * 100)}%`);
  $("stats-summary").innerHTML = stats.attempts
    ? `これまでの記録　回答 <strong>${stats.attempts}</strong>問　正答率 <strong>${rate}%</strong>　平均回答時間 <strong>${avg}秒</strong>${genreRows.length ? `<br>ジャンル別：${genreRows.join(" ／ ")}` : ""}`
    : "ここに挑戦回数や正答率などの記録が蓄積されます。";
}
function init() {
  best = Number(localStorage.getItem(BEST_KEY) || 0);
  $("best-at-start").textContent = `通常モードの自己ベスト：${best.toLocaleString("ja-JP")}点`;
  document.querySelectorAll('input[name="mode"]').forEach((radio) => radio.addEventListener("change", () => {
    $("time-setting").hidden = selectedMode() !== "timed";
  }));
  document.querySelectorAll('#genre-options input').forEach((input) => input.addEventListener("change", updateGenreCount));
  $("start-button").addEventListener("click", startGame);
  $("retry-button").addEventListener("click", startGame);
  $("home-button").addEventListener("click", () => {
    stopTimerAnimation();
    $("best-at-start").textContent = `通常モードの自己ベスト：${Number(localStorage.getItem(BEST_KEY) || 0).toLocaleString("ja-JP")}点`;
    updateStatsSummary();
    showScreen("start-screen");
  });
  $("answer-form").addEventListener("submit", acceptAnswer);
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.repeat) return;
    if (!$("result-screen").hidden) {
      event.preventDefault();
      $("retry-button").click();
    } else if (!$("game-screen").hidden && locked) {
      event.preventDefault();
      if (questionTimeout) { clearTimeout(questionTimeout); questionTimeout = null; }
      if (mode === "normal" && $("feedback").classList.contains("wrong")) endGame("読みを間違えました。");
      else nextQuestion();
    }
  });
  updateGenreCount();
  updateStatsSummary();
  loadQuestions().then((data) => {
    questionBank = data;
    if (!questionBank.length) throw new Error("問題データが空です。");
    $("start-button").disabled = false;
    renderGenreTotals();
  }).catch((error) => {
    $("start-button").disabled = true;
    $("start-button").textContent = "問題データを確認してください";
    $("best-at-start").textContent = error.message;
  });
}
init();
