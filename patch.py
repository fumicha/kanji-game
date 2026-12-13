from pathlib import Path
p=Path('/mnt/data/kanji-work/app.js')
s=p.read_text()
s=s.replace('const GENRES = ["動物", "植物", "食べ物", "自然", "身体", "生活", "文化", "社会", "言葉・抽象", "その他"];', 'const GENRES = ["動物", "植物", "食べ物", "自然", "身体", "生活", "文化", "社会", "言葉・抽象", "その他"];\nconst NORMAL_QUESTION_SECONDS = 15;')
s=s.replace('let timerId = null;\nlet questionTimeout = null;', 'let timerId = null;\nlet questionTimeout = null;\nlet animationFrameId = null;\nlet gameDeadline = 0;\nlet questionDeadline = 0;\nlet currentShownAt = 0;\nlet devDifficulty = null;\nlet devType = "all";')
# Replace timer display function
start=s.index('function setTimerDisplay() {')
end=s.index('\nfunction chooseNormalQuestion()', start)
s=s[:start]+'''function setTimerDisplay(now = performance.now()) {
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
''' + s[end:]
# replace nextQuestion
start=s.index('function nextQuestion() {')
end=s.index('\nfunction selectedMode()', start)
s=s[:start]+'''function nextQuestion() {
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
  requestAnimationFrame(() => { if (!input.disabled && !$("game-screen").hidden) input.focus({ preventScroll: true }); });
}
''' + s[end:]
# startGame replace timer setup sections
s=s.replace('  if (timerId) clearInterval(timerId);\n  if (questionTimeout) clearTimeout(questionTimeout);', '  if (timerId) clearInterval(timerId);\n  stopTimerAnimation();\n  if (questionTimeout) clearTimeout(questionTimeout);')
s=s.replace('  timeLeft = timeLimit;\n  startedAt = Date.now();', '  timeLeft = timeLimit;\n  startedAt = Date.now();\n  gameDeadline = performance.now() + timeLimit * 1000;')
s=s.replace('  $("timer").hidden = mode !== "timed";\n  $("time-progress").hidden = mode !== "timed";\n  if (mode === "timed") setTimerDisplay();', '  $("timer").hidden = mode !== "timed";\n  $("question-timer").hidden = mode !== "normal";\n  $("time-progress").hidden = false;\n  $("time-progress-fill").style.width = "100%";')
# remove interval block after nextQuestion
old='''  if (mode === "timed") {
    timerId = window.setInterval(() => {
      timeLeft = Math.max(0, timeLeft - 1);
      setTimerDisplay();
      if (timeLeft <= 0) endGame("時間終了");
    }, 1000);
  }
'''
s=s.replace(old,'')
# endGame stop animation
s=s.replace('function endGame(reason) {\n  if (timerId)', 'function endGame(reason) {\n  stopTimerAnimation();\n  if (timerId)')
# insert timeout + dev funcs before acceptAnswer
marker='function acceptAnswer(event) {'
insert='''function handleQuestionTimeout() {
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

function matchesDevFilters(item) {
  if (devDifficulty !== null && Number(item.difficulty) !== devDifficulty) return false;
  if (devType === "character" && item.kind !== "character") return false;
  if (devType === "extended") {
    const visible = [item.written || "", ...(item.parts || []).map(part => part.text || "")].join("");
    if (![...visible].some(ch => ch.codePointAt(0) > 0xFFFF)) return false;
  }
  return true;
}

function runDeveloperCommand(command) {
  const [name, value] = command.trim().split(/\\s+/, 2);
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

'''
s=s.replace(marker,insert+marker)
# command intercept and time elapsed uses currentShownAt
s=s.replace('  const input = $("answer");\n  const given = normalizeReading(input.value);', '  const input = $("answer");\n  if (input.value.trim().startsWith("/")) { runDeveloperCommand(input.value.trim()); return; }\n  const given = normalizeReading(input.value);')
# stop normal per-question clock on answer, but preserve timed global
s=s.replace('  locked = true;\n  input.disabled = true;\n  const elapsed', '  locked = true;\n  input.disabled = true;\n  if (mode === "normal") { questionDeadline = 0; $("question-timer").textContent = ""; }\n  const elapsed')
# simplify currentShownAt wrapper
s=s.replace('let currentShownAt = 0;\nconst originalNextQuestion = nextQuestion;\nnextQuestion = function() { originalNextQuestion(); currentShownAt = Date.now(); };\n','')
# update filter loading after mapping
s=s.replace('  }).map((item) => ({ ...item, genres: inferGenres(item) }));', '  }).map((item) => ({ ...item, genres: inferGenres(item) }));')
# Start game applies developer filters
s=s.replace('  sessionGenres = questionBank.filter((item) => item.genres.some((genre) => selectedGenres.includes(genre)));', '  sessionGenres = questionBank.filter((item) => item.genres.some((genre) => selectedGenres.includes(genre)) && matchesDevFilters(item));')
# home stop timer animation
s=s.replace('  $("home-button").addEventListener("click", () => {\n    $("best-at-start")', '  $("home-button").addEventListener("click", () => {\n    stopTimerAnimation();\n    $("best-at-start")')
# Add keyboard shortcuts and result Enter
s=s.replace('  $("answer-form").addEventListener("submit", acceptAnswer);', '''  $("answer-form").addEventListener("submit", acceptAnswer);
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
  });''')
p.write_text(s)

# HTML timer display
p=Path('/mnt/data/kanji-work/index.html')
s=p.read_text()
s=s.replace('<span id="timer" class="timer" hidden>60</span>', '<span id="question-timer" class="timer question-timer" hidden>15.0秒</span><span id="timer" class="timer" hidden>01:00</span>')
p.write_text(s)

# CSS timer styles + smoother progress
p=Path('/mnt/data/kanji-work/style.css')
s=p.read_text()
s=s.replace('.timer.urgent { color: var(--danger); }', '.timer.urgent { color: var(--danger); }\n.question-timer { font-size: 19px; }')
s=s.replace('transition: width .2s linear;', 'transition: none;')
p.write_text(s)

# README
p=Path('/mnt/data/kanji-work/README.md')
s=p.read_text()
s=s.replace('- **通常モード**：正解3問ごとに出題の中心難易度が1段階上がる適応型。誤答で終了。', '- **通常モード**：正解3問ごとに出題の中心難易度が1段階上がる適応型。1問15秒。誤答・時間切れで終了。')
s=s.replace('- **タイムアタック**：難易度調整なしのランダム出題。30秒・60秒・120秒から選択。誤答しても続行。', '- **タイムアタック**：難易度調整なしのランダム出題。30秒・60秒・120秒から選択。誤答しても続行。残り時間は滑らかに表示。')
s += '''\n\n## 開発者向けコマンド\nゲーム中の回答欄に次のコマンドを入力してEnterで実行します。通常の画面にはコマンド一覧を表示しません。\n- `/difficulty 1`〜`/difficulty 7`：指定難易度だけ出題\n- `/difficulty all`：難易度指定を解除\n- `/type character`：単字問題だけ出題\n- `/type extended`：Unicode補助平面の文字を含む問題だけ出題\n- `/type all`：種類指定を解除\n- `/source`：現在の問題の出典を表示\n- `/filters`：現在の開発フィルターを表示\n\nコマンドは既存データに該当問題がある場合にのみ出題します。現行の `data/words.json` には単字問題およびUnicode補助平面の文字が収録されていないため、これらのコマンドを使うには、出典を確認した問題データの追加が別途必要です。\n'''
