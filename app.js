const DATA_URL = "./data/words.json";
const BASE_POINTS = { 1: 10, 2: 20, 3: 40, 4: 70, 5: 110, 6: 160, 7: 250 };
const BEST_KEY = "rareKanjiBestScore";

const $ = (id) => document.getElementById(id);
const screens = ["start-screen", "game-screen", "result-screen"];
let questions = [];
let current = null;
let score = 0;
let combo = 0;
let best = Number(localStorage.getItem(BEST_KEY) || 0);
let answered = 0;
let locked = false;

function showScreen(id) {
  screens.forEach((screen) => { $(screen).hidden = screen !== id; });
}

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

function partsFor(item) {
  // parts がなければ written の文字列をそのまま表示する。
  return item.parts || [{ text: item.written }];
}

function renderQuestion(item) {
  const host = $("question");
  host.replaceChildren();
  for (const part of partsFor(item)) {
    if (part.text !== undefined) {
      host.append(document.createTextNode(part.text));
    } else if (part.glyphId) {
      const img = document.createElement("img");
      img.className = "glyph";
      img.alt = part.alt || "登録字形";
      img.src = `./assets/glyphs/${encodeURIComponent(part.glyphId)}.svg`;
      img.onerror = () => {
        img.replaceWith(document.createTextNode(`〔字形:${part.glyphId}〕`));
      };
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
    // 熟語は2文字以上。単字は独立した読みと出典を確認したものだけ出題する。
    if (item.kind === "character") return item.standaloneVerified === true && Boolean(item.source);
    if (item.kind !== "word") return false;
    const writtenLength = item.written ? Array.from(item.written).length : 0;
    return writtenLength >= 2 || Array.isArray(item.parts);
  });
}

function updateHud() {
  $("score").textContent = score.toLocaleString("ja-JP");
  $("combo").textContent = combo;
  $("best").textContent = best.toLocaleString("ja-JP");
  $("progress-fill").style.width = `${Math.min(100, answered / Math.max(questions.length, 1) * 100)}%`;
}

function nextQuestion() {
  if (questions.length === 0) return endGame("出題できる問題がありません。");
  if (answered >= questions.length) {
    questions = shuffle(questions);
    answered = 0;
  }
  current = questions[answered];
  locked = false;
  $("difficulty-label").textContent = `難易度 ${current.difficulty}`;
  $("question-kind").textContent = current.kind === "character" ? "単字" : "熟語";
  renderQuestion(current);
  $("answer").value = "";
  $("answer").disabled = false;
  $("feedback").textContent = "";
  $("feedback").className = "feedback";
  $("answer").focus();
  updateHud();
}

function startGame() {
  score = 0;
  combo = 0;
  answered = 0;
  questions = shuffle(window.questionBank);
  showScreen("game-screen");
  updateHud();
  nextQuestion();
}

function endGame(reason) {
  $("final-score").textContent = score.toLocaleString("ja-JP");
  $("result-title").textContent = "ゲーム終了";
  $("result-detail").textContent = `${reason} 正解数：${answered}問。最高記録：${best.toLocaleString("ja-JP")}点。`;
  showScreen("result-screen");
}

function acceptAnswer(event) {
  event.preventDefault();
  if (locked || !current) return;
  const input = $("answer");
  const given = normalizeReading(input.value);
  const expected = normalizeReading(current.reading);
  if (!given) return;

  if (given === expected) {
    locked = true;
    combo += 1;
    const multiplier = 1 + Math.floor((combo - 1) / 5) * 0.25;
    const earned = Math.round((BASE_POINTS[current.difficulty] || 10) * multiplier);
    score += earned;
    answered += 1;
    if (score > best) {
      best = score;
      localStorage.setItem(BEST_KEY, String(best));
    }
    $("feedback").textContent = `正解！ +${earned}点`;
    $("feedback").className = "feedback correct";
    updateHud();
    window.setTimeout(nextQuestion, 650);
  } else {
    locked = true;
    combo = 0;
    input.disabled = true;
    $("feedback").textContent = `不正解。正解は「${current.reading}」`;
    $("feedback").className = "feedback wrong";
    updateHud();
    window.setTimeout(() => endGame("読みを間違えました。"), 1100);
  }
}

async function init() {
  $("best-at-start").textContent = `自己ベスト：${best.toLocaleString("ja-JP")}点`;
  $("start-button").addEventListener("click", startGame);
  $("retry-button").addEventListener("click", startGame);
  $("home-button").addEventListener("click", () => {
    $("best-at-start").textContent = `自己ベスト：${best.toLocaleString("ja-JP")}点`;
    showScreen("start-screen");
  });
  $("answer-form").addEventListener("submit", acceptAnswer);
  try {
    window.questionBank = await loadQuestions();
    if (window.questionBank.length === 0) throw new Error("問題データが空です。");
  } catch (error) {
    $("start-button").disabled = true;
    $("start-button").textContent = "問題データを確認してください";
    $("best-at-start").textContent = error.message;
  }
}
init();
