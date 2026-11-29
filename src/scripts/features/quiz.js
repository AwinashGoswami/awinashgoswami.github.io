(function () {
  // Quiz state is kept in this module so other pages cannot change it.
  let quizQuestions = [];
  let quizIndex = 0;
  let quizPage = 0;
  let quizScore = 0;
  let quizResponses = [];
  let quizAnswered = false;
  let quizSelectedIndex = null;
  let quizLevel = null;
  let quizStudentName = "";
  let quizFatherName = "";
  let quizStartedAt = null;
  let quizCompletionStatus = "completed";
  let quizTimerId = null;
  let quizTimeRemaining = 0;
  let quizPaused = false;
  let quizAudioCtx = null;
  let quizAudioCompressor = null;
  const QUIZ_PAGE_SIZE = 10;
  const QUIZ_SECONDS_PER_QUESTION = 30;
  const QUIZ_ORDER_VERSION = 2;

  // Create the quiz form, question area, and report-card containers.
  function render(level) {
    const meta = CATEGORY_META[level];
    CSHtml.replaceContents(
      document.getElementById("main-content"),
      QuizView.render(
        meta.label,
        ClassroomFeature.breadcrumb(level, "Quiz"),
        (QUIZZES[level] || []).length,
        meta.subtitle,
      ),
    );
    startQuiz(level);
  }

  function startQuiz(level) {
    clearInterval(quizTimerId);
    quizLevel = level || quizLevel;
    const sourceQuestions = QUIZZES[quizLevel] || [];
    if (!sourceQuestions.length) {
      CSHtml.replaceContents(
        document.getElementById("quiz-student-form"),
        QuizView.renderUnavailableMessage(),
      );
      $("#quiz-student-form").show();
      return;
    }
    const storageKey = getQuizStorageKey(quizLevel);
    let savedSession = null;
    try {
      const rawSession = safeGetStorage(storageKey); savedSession = rawSession ? JSON.parse(rawSession) : null;
    } catch (error) {
      safeRemoveStorage(storageKey);
    }

    // Resume only sessions that still match the current question data.
    const validOrder =
      savedSession &&
      savedSession.orderVersion === QUIZ_ORDER_VERSION &&
      Array.isArray(savedSession.order) &&
      savedSession.order.length === sourceQuestions.length &&
      savedSession.order.every(function (index, position) {
        return index === position;
      }) &&
      new Set(savedSession.order).size === sourceQuestions.length;
    const validResponses =
      validOrder &&
      Array.isArray(savedSession.responses) &&
      savedSession.responses.length === sourceQuestions.length &&
      savedSession.responses.every(function (response, index) {
        const sourceQuestion = sourceQuestions[savedSession.order[index]];
        return (
          response === null ||
          (Number.isInteger(response) &&
            response >= 0 &&
            response < sourceQuestion.opts.length)
        );
      });

    if (
      validOrder &&
      validResponses &&
      typeof savedSession.studentName === "string" &&
      savedSession.studentName.trim() &&
      typeof savedSession.fatherName === "string" &&
      savedSession.fatherName.trim() &&
      typeof savedSession.startedAt === "string" &&
      !Number.isNaN(Date.parse(savedSession.startedAt)) &&
      Number.isInteger(savedSession.index) &&
      savedSession.index >= 0 &&
      savedSession.index < sourceQuestions.length &&
      Number.isInteger(savedSession.timeRemaining) &&
      savedSession.timeRemaining > 0 &&
      savedSession.timeRemaining <= QUIZ_SECONDS_PER_QUESTION
    ) {
      quizQuestions = savedSession.order.map(function (index) {
        return sourceQuestions[index];
      });
      quizIndex = savedSession.index;
      quizResponses = savedSession.responses;
      quizScore = countCorrectAnswers();
      quizTimeRemaining = savedSession.timeRemaining;
      quizStudentName = savedSession.studentName;
      quizFatherName = savedSession.fatherName;
      quizStartedAt = savedSession.startedAt;
      quizPaused = savedSession.paused === true;
      quizAnswered = Number.isInteger(quizResponses[quizIndex]);
      quizSelectedIndex = quizAnswered ? quizResponses[quizIndex] : null;
      showActiveQuiz();
    } else {
      safeRemoveStorage(storageKey);
      quizQuestions = [];
      quizIndex = 0;
      quizScore = 0;
      quizTimeRemaining = QUIZ_SECONDS_PER_QUESTION;
      quizResponses = [];
      quizStudentName = "";
      quizFatherName = "";
      quizStartedAt = null;
      quizPaused = false;
      quizAnswered = false;
      quizSelectedIndex = null;
      $("#quiz-student-form").show();
      $("#quiz-body, #quiz-result").hide();
    }
  }

  function showActiveQuiz() {
    quizPage = Math.floor(quizIndex / QUIZ_PAGE_SIZE);
    $("#quiz-student-form, #quiz-result").hide();
    $("#quiz-body").show();
    renderQuestion();
    updateQuizTimer();
    updateQuizPauseButton();
    startQuizTimer();
  }

  // Count down once per second, pausing after an answer or when requested.
  function startQuizTimer() {
    clearInterval(quizTimerId);
    quizTimerId = null;
    if (quizPaused || Number.isInteger(quizResponses[quizIndex])) return;
    quizTimerId = setInterval(function () {
      quizTimeRemaining--;
      if (quizTimeRemaining <= 9 && quizTimeRemaining >= 0) {
        playCountdownTickSound();
      }
      updateQuizTimer();
      persistQuizSession();
      if (quizTimeRemaining <= 0) {
        if (!Number.isInteger(quizResponses[quizIndex])) {
          playSkipSound();
        }
        triggerQuestionTransitionAnimation();
        advanceQuizQuestion();
      }
    }, 1000);
  }

  $(document).on("submit", "#quiz-student-form", function (event) {
    event.preventDefault();
    quizStudentName = $("#quiz-student-name").val().trim();
    quizFatherName = $("#quiz-father-name").val().trim();
    if (!quizStudentName || !quizFatherName) return;
    quizQuestions = QUIZZES[quizLevel].slice();
    quizResponses = Array(quizQuestions.length).fill(null);
    quizIndex = 0;
    quizPage = 0;
    quizScore = 0;
    quizTimeRemaining = QUIZ_SECONDS_PER_QUESTION;
    quizAnswered = false;
    quizSelectedIndex = null;
    quizStartedAt = new Date().toISOString();
    quizCompletionStatus = "completed";
    showActiveQuiz();
    persistQuizSession();
  });

  function safeGetStorage(key) {
    try {
      return localStorage.getItem(key);
    } catch (e) {
      return null;
    }
  }
  function safeSetStorage(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch (error) {
      console.warn("Quiz progress could not be saved:", error);
    }
  }
  function safeRemoveStorage(key) {
    try {
      localStorage.removeItem(key);
    } catch (e) {}
  }

  function getQuizStorageKey(level) {
    return "cs-study-quiz:" + level;
  }

  function persistQuizSession() {
    if (!quizLevel || !quizQuestions.length || !quizQuestions[quizIndex])
      return;
    const sourceQuestions = QUIZZES[quizLevel];
    const order = quizQuestions.map(function (question) {
      return sourceQuestions.indexOf(question);
    });
    try {
      safeSetStorage(
        getQuizStorageKey(quizLevel),
        JSON.stringify({
          orderVersion: QUIZ_ORDER_VERSION,
          order,
          index: quizIndex,
          score: quizScore,
          responses: quizResponses,
          timeRemaining: quizTimeRemaining,
          paused: quizPaused,
          studentName: quizStudentName,
          fatherName: quizFatherName,
          startedAt: quizStartedAt,
        }),
      );
    } catch (error) {
      // Storage may be disabled or full; the in-memory quiz still works.
    }
  }

  // Optional audio feedback. Reuse one context for all quiz sounds.
  function ensureQuizAudioContext() {
    if (!window.AudioContext && !window.webkitAudioContext) return null;
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!quizAudioCtx) quizAudioCtx = new AudioCtor();
    if (!quizAudioCompressor && quizAudioCtx.createDynamicsCompressor) {
      quizAudioCompressor = quizAudioCtx.createDynamicsCompressor();
      quizAudioCompressor.threshold.value = -1;
      quizAudioCompressor.knee.value = 0;
      quizAudioCompressor.ratio.value = 20;
      quizAudioCompressor.attack.value = 0.003;
      quizAudioCompressor.release.value = 0.15;
      quizAudioCompressor.connect(quizAudioCtx.destination);
    }
    if (quizAudioCtx.state === "suspended") {
      quizAudioCtx.resume();
    }
    return quizAudioCtx;
  }

  function playQuizTone({ frequency, duration, type, volume, delay, sweepTo }) {
    const context = ensureQuizAudioContext();
    if (!context) return;
    const oscillator = context.createOscillator();
    const gainNode = context.createGain();
    const startAt = context.currentTime + (delay || 0);
    oscillator.type = type || "sine";
    oscillator.frequency.setValueAtTime(frequency, startAt);
    if (sweepTo) {
      oscillator.frequency.exponentialRampToValueAtTime(
        sweepTo,
        startAt + duration,
      );
    }
    gainNode.gain.setValueAtTime(0.0001, startAt);
    gainNode.gain.exponentialRampToValueAtTime(volume || 0.04, startAt + 0.01);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
    oscillator.connect(gainNode);
    gainNode.connect(quizAudioCompressor || context.destination);
    oscillator.start(startAt);
    oscillator.stop(startAt + duration + 0.03);
  }

  function playQuizNoiseBurst({ duration, volume, delay, highPass }) {
    const context = ensureQuizAudioContext();
    if (!context) return;
    const buffer = context.createBuffer(
      1,
      Math.max(1, Math.floor(context.sampleRate * duration)),
      context.sampleRate,
    );
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const envelope = 1 - i / data.length;
      data[i] = (Math.random() * 2 - 1) * envelope;
    }
    const source = context.createBufferSource();
    const gainNode = context.createGain();
    const filter = context.createBiquadFilter();
    const startAt = context.currentTime + (delay || 0);
    source.buffer = buffer;
    filter.type = highPass ? "highpass" : "lowpass";
    filter.frequency.value = highPass || 9000;
    gainNode.gain.setValueAtTime(0.0001, startAt);
    gainNode.gain.exponentialRampToValueAtTime(volume || 0.12, startAt + 0.008);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
    source.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(quizAudioCompressor || context.destination);
    source.start(startAt);
    source.stop(startAt + duration + 0.02);
  }

  function playCountdownTickSound() {
    playQuizTone({
      frequency: 870,
      duration: 0.06,
      type: "triangle",
      volume: 1,
      sweepTo: 620,
    });
  }

  function playCorrectAnswerSound() {
    playQuizTone({
      frequency: 620,
      duration: 0.12,
      type: "triangle",
      volume: 1,
      sweepTo: 860,
    });
    playQuizTone({
      frequency: 840,
      duration: 0.14,
      type: "triangle",
      volume: 1,
      delay: 0.08,
      sweepTo: 1060,
    });
    playQuizTone({
      frequency: 1090,
      duration: 0.18,
      type: "triangle",
      volume: 1,
      delay: 0.16,
      sweepTo: 1360,
    });
  }

  function playWrongAnswerSound() {
    playQuizTone({
      frequency: 420,
      duration: 0.16,
      type: "sawtooth",
      volume: 1,
      sweepTo: 180,
    });
    playQuizTone({
      frequency: 260,
      duration: 0.22,
      type: "square",
      volume: 1,
      delay: 0.1,
      sweepTo: 120,
    });
  }

  function playSkipSound() {
    playQuizTone({
      frequency: 490,
      duration: 0.08,
      type: "sine",
      volume: 1,
      sweepTo: 360,
    });
    playQuizTone({
      frequency: 360,
      duration: 0.12,
      type: "sine",
      volume: 1,
      delay: 0.07,
      sweepTo: 240,
    });
  }

  function playResultSound() {
    playQuizTone({
      frequency: 620,
      duration: 0.2,
      type: "triangle",
      volume: 1,
      sweepTo: 760,
    });
    playQuizTone({
      frequency: 780,
      duration: 0.2,
      type: "triangle",
      volume: 1,
      delay: 0.16,
      sweepTo: 980,
    });
    playQuizTone({
      frequency: 980,
      duration: 0.3,
      type: "triangle",
      volume: 1,
      delay: 0.32,
      sweepTo: 1170,
    });
    [0, 0.13, 0.27, 0.41, 0.56, 0.72, 0.89, 1.08].forEach(function (delay) {
      playQuizNoiseBurst({ duration: 0.1, volume: 1, delay, highPass: 1100 });
    });
  }

  function triggerQuestionTransitionAnimation() {
    const card = document.querySelector(".quiz-card");
    if (!card) return;
    card.classList.remove("question-flash", "question-slide-up");
    void card.offsetWidth;
    card.classList.add("question-flash");
    window.setTimeout(function () {
      card.classList.remove("question-flash");
      card.classList.add("question-slide-up");
      window.setTimeout(function () {
        card.classList.remove("question-slide-up");
      }, 450);
    }, 120);
  }

  // Keep question progress and pagination in sync with the current index.
  function updateQuizTimer() {
    const seconds = Math.max(quizTimeRemaining, 0);
    const timer = $("#quiz-timer");
    timer
      .removeClass("timer-warning timer-danger")
      .toggleClass("timer-warning", seconds <= 10 && seconds > 5)
      .toggleClass("timer-danger", seconds <= 5);
    timer.text(seconds + "s");
    $("#quiz-timer-bar")
      .css(
        "width",
        ((seconds / QUIZ_SECONDS_PER_QUESTION) * 100).toFixed(0) + "%",
      )
      .toggleClass("timer-warning", seconds <= 10 && seconds > 5)
      .toggleClass("timer-danger", seconds <= 5)
      .parent()
      .attr("aria-valuenow", seconds);
  }

  function getQuizPageInfo() {
    const pageStart = quizPage * QUIZ_PAGE_SIZE;
    const pageEnd = Math.min(pageStart + QUIZ_PAGE_SIZE, quizQuestions.length);
    const questionsInPage = pageEnd - pageStart;
    const pageNumber = Math.floor(quizIndex / QUIZ_PAGE_SIZE) + 1;
    return {
      pageStart,
      pageEnd,
      questionsInPage,
      pageNumber,
      totalPages: Math.max(1, Math.ceil(quizQuestions.length / QUIZ_PAGE_SIZE)),
    };
  }

  function renderPaginationButtons() {
    const totalPages = Math.max(
      1,
      Math.ceil(quizQuestions.length / QUIZ_PAGE_SIZE),
    );
    const pageWrap = $("#quiz-pagination").empty();
    const startPage = Math.max(0, Math.min(quizPage - 4, totalPages - 10));
    const endPage = Math.min(totalPages, startPage + 10);

    const prevBtn = $(
      '<button type="button" class="btn btn-sm btn-outline-secondary me-2 mb-2 quiz-page-nav" data-nav="prev" aria-label="Previous page"><i class="bi bi-arrow-left"></i></button>',
    );
    pageWrap.append(prevBtn);

    for (let p = startPage; p < endPage; p++) {
      const pageButton = $(
        '<button type="button" class="btn btn-sm me-2 mb-2 ' +
          (p === quizPage ? "btn-primary-custom" : "btn-outline-secondary") +
          ' quiz-page-btn">' +
          (p + 1) +
          "</button>",
      );
      pageButton.data("page", p);
      pageWrap.append(pageButton);
    }

    const nextBtn = $(
      '<button type="button" class="btn btn-sm btn-outline-secondary ms-1 mb-2 quiz-page-nav" data-nav="next" aria-label="Next page"><i class="bi bi-arrow-right"></i></button>',
    );
    pageWrap.append(nextBtn);
  }

  function renderQuestion() {
    const q = quizQuestions[quizIndex];
    if (!q) return;
    quizSelectedIndex = quizResponses[quizIndex];
    quizAnswered = Number.isInteger(quizSelectedIndex);
    const pageInfo = getQuizPageInfo();
    $("#quiz-progress-bar").css(
      "width",
      ((quizIndex / quizQuestions.length) * 100).toFixed(0) + "%",
    );
    $("#quiz-q-label").text(
      "Question " + (quizIndex + 1) + " of " + quizQuestions.length,
    );
    $("#quiz-page-indicator").text(
      "Page " + pageInfo.pageNumber + " of " + pageInfo.totalPages,
    );
    $("#quiz-score-badge").text(
      "Score: " + quizScore + " / " + countAttemptedQuestions(),
    );
    $("#quiz-question").text(q.q);
    $("#quiz-feedback").hide().removeClass("correct incorrect").text("");
    $("#quiz-next").hide();
    renderPaginationButtons();
    const wrap = $("#quiz-options").empty();
    q.opts.forEach(function (opt, i) {
      const option = $("<button>", {
        class: "quiz-option",
        "data-idx": i,
      }).text(String.fromCharCode(65 + i) + ". " + opt);
      wrap.append(option);
    });
    if (quizAnswered && quizSelectedIndex !== null) {
      const correct = q.ans;
      $(".quiz-option").prop("disabled", true);
      $('[data-idx="' + correct + '"]').addClass("correct");
      if (quizSelectedIndex !== correct) {
        $('[data-idx="' + quizSelectedIndex + '"]').addClass("incorrect");
      }
      $("#quiz-feedback")
        .addClass(quizSelectedIndex === correct ? "correct" : "incorrect")
        .text(
          quizSelectedIndex === correct
            ? "Correct!"
            : "Incorrect â€” correct answer: " +
                String.fromCharCode(65 + correct) +
                ".",
        )
        .show();
      $("#quiz-next").show();
    }
    updateQuizTimer();
    persistQuizSession();
  }

  $(document).on("click", ".quiz-option", function () {
    if (quizPaused || quizAnswered) return;
    clearInterval(quizTimerId);
    quizTimerId = null;
    quizAnswered = true;
    const chosen = parseInt($(this).data("idx"));
    quizSelectedIndex = chosen;
    const correct = quizQuestions[quizIndex].ans;
    $(".quiz-option").prop("disabled", true);
    if (chosen === correct) {
      $(this).addClass("correct");
      $("#quiz-feedback").addClass("correct").text("Correct!").show();
      playCorrectAnswerSound();
    } else {
      $(this).addClass("incorrect");
      $('[data-idx="' + correct + '"]').addClass("correct");
      $("#quiz-feedback")
        .addClass("incorrect")
        .text(
          "Incorrect â€” correct answer: " +
            String.fromCharCode(65 + correct) +
            ".",
        )
        .show();
      playWrongAnswerSound();
    }
    quizResponses[quizIndex] = chosen;
    quizScore = countCorrectAnswers();
    $("#quiz-score-badge").text(
      "Score: " + quizScore + " / " + countAttemptedQuestions(),
    );
    $("#quiz-next").show();
    persistQuizSession();
  });

  $(document).on("click", ".quiz-page-btn", function () {
    if (quizPaused) return;
    const targetPage = parseInt($(this).data("page"), 10);
    if (Number.isNaN(targetPage)) return;
    quizPage = targetPage;
    quizIndex = quizPage * QUIZ_PAGE_SIZE;
    quizTimeRemaining = QUIZ_SECONDS_PER_QUESTION;
    renderQuestion();
    startQuizTimer();
  });

  $(document).on("click", ".quiz-page-nav", function () {
    if (quizPaused) return;
    const direction = $(this).data("nav");
    const totalPages = Math.max(
      1,
      Math.ceil(quizQuestions.length / QUIZ_PAGE_SIZE),
    );
    if (direction === "prev") {
      quizPage = Math.max(0, quizPage - 1);
    } else {
      quizPage = Math.min(totalPages - 1, quizPage + 1);
    }
    quizIndex = quizPage * QUIZ_PAGE_SIZE;
    quizTimeRemaining = QUIZ_SECONDS_PER_QUESTION;
    renderQuestion();
    startQuizTimer();
  });

  function advanceQuizQuestion() {
    const pageInfo = getQuizPageInfo();
    const questionsInPage = Math.min(
      QUIZ_PAGE_SIZE,
      quizQuestions.length - pageInfo.pageStart,
    );
    const localIndex = quizIndex - pageInfo.pageStart;

    if (!Number.isInteger(quizResponses[quizIndex])) {
      playSkipSound();
    }

    if (quizIndex >= quizQuestions.length - 1) {
      finishQuiz();
      return;
    }
    if (localIndex >= questionsInPage - 1) quizPage++;
    triggerQuestionTransitionAnimation();
    quizIndex++;
    quizTimeRemaining = QUIZ_SECONDS_PER_QUESTION;
    renderQuestion();
    startQuizTimer();
  }

  $(document).on("click", "#quiz-next", function () {
    if (quizPaused) return;
    advanceQuizQuestion();
  });

  function updateQuizPauseButton() {
    const button = $("#quiz-pause");
    button.attr("aria-pressed", quizPaused ? "true" : "false");
    CSHtml.replaceContents(
      button[0],
      QuizView.renderPauseButton(quizPaused),
    );
  }

  $(document).on("click", "#quiz-pause", function () {
    quizPaused = !quizPaused;
    if (quizPaused) {
      clearInterval(quizTimerId);
      quizTimerId = null;
    } else {
      startQuizTimer();
    }
    updateQuizPauseButton();
    persistQuizSession();
  });

  let quizStopConfirmOpen = false;

  function trapConfirmDialogFocus(backdrop, event) {
    if (event.key !== "Tab") return;
    const buttons = Array.from(backdrop.querySelectorAll("button:not([disabled])"));
    if (!buttons.length) return;
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function ensureQuizStopConfirmModal() {
    let backdrop = document.getElementById("quiz-stop-confirm");
    if (backdrop) return backdrop;

    backdrop = document.createElement("div");
    backdrop.id = "quiz-stop-confirm";
    backdrop.className = "quiz-confirm-backdrop";
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    backdrop.setAttribute("aria-labelledby", "quiz-stop-confirm-title");
    backdrop.innerHTML = `
      <div class="quiz-confirm-dialog" role="document">
        <div class="quiz-confirm-icon"><i class="bi bi-exclamation-triangle-fill"></i></div>
        <h3 class="quiz-confirm-title" id="quiz-stop-confirm-title">Stop this quiz?</h3>
        <p class="quiz-confirm-message">Your progress will be saved as a stopped attempt.</p>
        <div class="quiz-confirm-actions">
          <button type="button" class="quiz-confirm-btn quiz-confirm-cancel" data-quiz-stop-action="cancel">Keep going</button>
          <button type="button" class="quiz-confirm-btn quiz-confirm-stop" data-quiz-stop-action="confirm">Stop quiz</button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);

    backdrop.addEventListener("click", function (event) {
      if (event.target === backdrop) closeQuizStopConfirm(false);
    });
    backdrop
      .querySelector('[data-quiz-stop-action="cancel"]')
      .addEventListener("click", function () {
        closeQuizStopConfirm(false);
      });
    backdrop
      .querySelector('[data-quiz-stop-action="confirm"]')
      .addEventListener("click", function () {
        closeQuizStopConfirm(true);
      });

    document.addEventListener("keydown", function (event) {
      if (!quizStopConfirmOpen) return;
      if (event.key === "Escape") {
        event.preventDefault();
        closeQuizStopConfirm(false);
        return;
      }
      trapConfirmDialogFocus(backdrop, event);
    });

    return backdrop;
  }

  function openQuizStopConfirm() {
    if (quizStopConfirmOpen) return;
    const backdrop = ensureQuizStopConfirmModal();
    backdrop._previousFocus = document.activeElement;
    quizStopConfirmOpen = true;

    // Pause the live timer while the confirmation is open, matching the
    // blocking behavior of the previous native confirm dialog.
    if (quizTimerId) {
      clearInterval(quizTimerId);
      quizTimerId = null;
      backdrop.dataset.timerWasRunning = "true";
    } else {
      backdrop.dataset.timerWasRunning = "false";
    }

    backdrop.classList.add("is-open");
    const confirmButton = backdrop.querySelector(
      '[data-quiz-stop-action="confirm"]',
    );
    if (confirmButton) confirmButton.focus();
  }

  function closeQuizStopConfirm(confirmed) {
    if (!quizStopConfirmOpen) return;
    const backdrop = document.getElementById("quiz-stop-confirm");
    quizStopConfirmOpen = false;
    if (backdrop) {
      backdrop.classList.remove("is-open");
      if (backdrop.dataset.timerWasRunning === "true" && !confirmed && !quizPaused) {
        startQuizTimer();
      }
      delete backdrop.dataset.timerWasRunning;
      if (backdrop._previousFocus && typeof backdrop._previousFocus.focus === "function") {
        backdrop._previousFocus.focus();
      }
      delete backdrop._previousFocus;
    }
    if (confirmed) finishQuiz("stopped");
  }

  $(document).on("click", "#quiz-stop", function () {
    openQuizStopConfirm();
  });

  let quizRestartConfirmOpen = false;

  function ensureQuizRestartConfirmModal() {
    let backdrop = document.getElementById("quiz-restart-confirm");
    if (backdrop) return backdrop;

    backdrop = document.createElement("div");
    backdrop.id = "quiz-restart-confirm";
    backdrop.className = "quiz-confirm-backdrop";
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    backdrop.setAttribute("aria-labelledby", "quiz-restart-confirm-title");
    backdrop.innerHTML = `
      <div class="quiz-confirm-dialog" role="document">
        <div class="quiz-confirm-icon"><i class="bi bi-exclamation-triangle-fill"></i></div>
        <h3 class="quiz-confirm-title" id="quiz-restart-confirm-title">Restart this quiz?</h3>
        <p class="quiz-confirm-message">Your progress will be reset and you will start over.</p>
        <div class="quiz-confirm-actions">
          <button type="button" class="quiz-confirm-btn quiz-confirm-cancel" data-quiz-restart-action="cancel">Keep going</button>
          <button type="button" class="quiz-confirm-btn quiz-confirm-stop" data-quiz-restart-action="confirm">Restart quiz</button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);

    backdrop.addEventListener("click", function (event) {
      if (event.target === backdrop) closeQuizRestartConfirm(false);
    });
    backdrop
      .querySelector('[data-quiz-restart-action="cancel"]')
      .addEventListener("click", function () {
        closeQuizRestartConfirm(false);
      });
    backdrop
      .querySelector('[data-quiz-restart-action="confirm"]')
      .addEventListener("click", function () {
        closeQuizRestartConfirm(true);
      });

    document.addEventListener("keydown", function (event) {
      if (!quizRestartConfirmOpen) return;
      if (event.key === "Escape") {
        event.preventDefault();
        closeQuizRestartConfirm(false);
        return;
      }
      trapConfirmDialogFocus(backdrop, event);
    });

    return backdrop;
  }

  function openQuizRestartConfirm() {
    if (quizRestartConfirmOpen) return;
    const backdrop = ensureQuizRestartConfirmModal();
    backdrop._previousFocus = document.activeElement;
    quizRestartConfirmOpen = true;

    if (quizTimerId) {
      clearInterval(quizTimerId);
      quizTimerId = null;
      backdrop.dataset.timerWasRunning = "true";
    } else {
      backdrop.dataset.timerWasRunning = "false";
    }

    backdrop.classList.add("is-open");
    const confirmButton = backdrop.querySelector(
      '[data-quiz-restart-action="confirm"]',
    );
    if (confirmButton) confirmButton.focus();
  }

  function closeQuizRestartConfirm(confirmed) {
    if (!quizRestartConfirmOpen) return;
    const backdrop = document.getElementById("quiz-restart-confirm");
    quizRestartConfirmOpen = false;
    if (backdrop) {
      backdrop.classList.remove("is-open");
      if (backdrop.dataset.timerWasRunning === "true" && !confirmed && !quizPaused) {
        startQuizTimer();
      }
      delete backdrop.dataset.timerWasRunning;
      if (backdrop._previousFocus && typeof backdrop._previousFocus.focus === "function") {
        backdrop._previousFocus.focus();
      }
      delete backdrop._previousFocus;
    }
    if (confirmed) restartQuizForStudent();
  }

  $(document).on("click", "#quiz-restart", function () {
    openQuizRestartConfirm();
  });

  function finishQuiz(status) {
    if ($("#quiz-result").is(":visible")) return;
    clearInterval(quizTimerId);
    quizPaused = false;
    quizCompletionStatus = status === "stopped" ? "stopped" : "completed";
    if (quizLevel) safeRemoveStorage(getQuizStorageKey(quizLevel));
    const attempted = countAttemptedQuestions();
    const skipped = quizQuestions.length - attempted;
    const pct = quizQuestions.length
      ? Math.round((quizScore / quizQuestions.length) * 100)
      : 0;
    const endTime = new Date();
    const message = getQuizPerformanceMessage(pct);
    playResultSound();
    $("#quiz-result-score").text(quizScore + "/" + quizQuestions.length);
    $("#quiz-result-pct").text(pct + "% correct");
    $("#quiz-report-student").text(quizStudentName);
    $("#quiz-report-father").text(quizFatherName);
    $("#quiz-report-class").text(getQuizClassLabel());
    const reportStatus = $("#quiz-report-status");
    reportStatus.toggleClass(
      "is-stopped",
      quizCompletionStatus === "stopped",
    );
    CSHtml.replaceContents(
      reportStatus[0],
      QuizView.renderCompletionStatus(quizCompletionStatus === "stopped"),
    );
    $("#quiz-report-message").text(message);
    $("#quiz-report-attempted").text(attempted);
    $("#quiz-report-skipped").text(skipped);
    $("#quiz-report-correct").text(quizScore);
    $("#quiz-report-incorrect").text(attempted - quizScore);
    $("#quiz-report-total").text(quizQuestions.length);
    $("#quiz-report-start-time").text(formatQuizLocalTime(quizStartedAt));
    $("#quiz-report-end-time").text(formatQuizLocalTime(endTime.toISOString()));
    $("#quiz-body").hide();
    $("#quiz-result").show();
  }

  function countAttemptedQuestions() {
    return quizResponses.filter(Number.isInteger).length;
  }

  function countCorrectAnswers() {
    return quizResponses.reduce(function (score, response, index) {
      return (
        score +
        (Number.isInteger(response) && response === quizQuestions[index].ans
          ? 1
          : 0)
      );
    }, 0);
  }

  function getQuizPerformanceMessage(percentage) {
    if (percentage >= 90) return "Outstanding work! You're a quiz superstar!";
    if (percentage >= 75)
      return "Fantastic effort! Keep that curiosity shining.";
    if (percentage >= 50)
      return "Great practice! Every question helps you grow.";
    return "Nice try! Keep learning and you'll level up.";
  }

  function getQuizClassLabel() {
    let board = "";
    if (quizLevel.indexOf("federal-board") !== -1) {
      board = "Federal Board";
    } else if (quizLevel.indexOf("sindh-board") !== -1) {
      board = "Sindh Board";
    } else if (quizLevel === "o-level" || quizLevel === "a-level") {
      board = "Cambridge";
    } else if (quizLevel === "university") {
      board = "University";
    }
    return board
      ? CATEGORY_META[quizLevel].label + " - " + board
      : CATEGORY_META[quizLevel].label;
  }

  function formatQuizLocalTime(isoTime) {
    return new Date(isoTime).toLocaleString(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    });
  }

  function escapeQuizSvgText(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  // Download the report as a self-contained SVG image.
  function downloadQuizReport() {
    const attempted = countAttemptedQuestions();
    const skipped = quizQuestions.length - attempted;
    const percentage = quizQuestions.length
      ? Math.round((quizScore / quizQuestions.length) * 100)
      : 0;
    // Escape student-provided text before interpolating it into the SVG file.
    const report = {
      student: escapeQuizSvgText(quizStudentName),
      father: escapeQuizSvgText(quizFatherName),
      className: escapeQuizSvgText(getQuizClassLabel()),
      status:
        quizCompletionStatus === "stopped" ? "Stopped early" : "Completed",
      score: quizScore + " / " + quizQuestions.length,
      percentage: percentage + "% correct",
      attempted: attempted,
      skipped: skipped,
      correct: quizScore,
      incorrect: attempted - quizScore,
      start: escapeQuizSvgText(formatQuizLocalTime(quizStartedAt)),
      end: escapeQuizSvgText($("#quiz-report-end-time").text()),
      message: escapeQuizSvgText(getQuizPerformanceMessage(percentage)),
    };
    const statusFill = quizCompletionStatus === "stopped" ? "#fff0e9" : "#e3f6e9";
    const statusColor = quizCompletionStatus === "stopped" ? "#b45309" : "#237d67";
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1120" viewBox="0 0 900 1120">
    <defs>
      <linearGradient id="header" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#0f172a"/><stop offset=".6" stop-color="#172554"/><stop offset="1" stop-color="#1d4ed8"/></linearGradient>
      <linearGradient id="score" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#2563eb"/><stop offset="1" stop-color="#60a5fa"/></linearGradient>
    </defs>
    <rect width="900" height="1120" rx="26" fill="#f0f5ff"/>
    <rect x="30" y="30" width="840" height="1060" rx="26" fill="#ffffff" stroke="#e2e8f0" stroke-width="2"/>
    <rect x="30" y="30" width="840" height="270" rx="26" fill="url(#header)"/>
    <circle cx="746" cy="140" r="62" fill="#2563eb" stroke="#93c5fd" stroke-width="3"/>
    <path d="M716 112h60v16c0 22-12 36-30 36s-30-14-30-36v-16m-12 4h12m60 0h12m-42 32v28m-20 0h40" fill="none" stroke="#ffffff" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="78" y="78" width="210" height="48" rx="24" fill="#ffffff" fill-opacity=".10" stroke="#bfdbfe" stroke-opacity=".28"/>
    <text x="183" y="109" text-anchor="middle" font-family="Arial,sans-serif" font-size="15" font-weight="700" letter-spacing="2" fill="#dbeafe">QUIZ REPORT</text>
    <text x="78" y="158" font-family="Arial,sans-serif" font-size="16" font-weight="700" letter-spacing="3" fill="#93c5fd">YOUR RESULTS ARE READY</text>
    <text x="78" y="208" font-family="Arial,sans-serif" font-size="34" font-weight="800" fill="#ffffff">Results for ${report.student}</text>
    <text x="78" y="250" font-family="Arial,sans-serif" font-size="18" fill="#bfdbfe">${report.message}</text>
    <rect x="78" y="328" width="380" height="62" rx="14" fill="#f0f5ff" stroke="#e2e8f0"/>
    <text x="98" y="365" font-family="Arial,sans-serif" font-size="17" fill="#334155">Father: <tspan font-weight="700">${report.father}</tspan></text>
    <rect x="470" y="328" width="352" height="62" rx="14" fill="#f0f5ff" stroke="#e2e8f0"/>
    <text x="490" y="365" font-family="Arial,sans-serif" font-size="17" fill="#334155">${report.className}</text>
    <rect x="78" y="410" width="744" height="190" rx="24" fill="url(#score)"/>
    <text x="450" y="458" text-anchor="middle" font-family="Arial,sans-serif" font-size="16" font-weight="700" letter-spacing="3" fill="#dbeafe">YOUR SCORE</text>
    <text x="450" y="526" text-anchor="middle" font-family="Arial,sans-serif" font-size="58" font-weight="800" fill="#ffffff">${report.score}</text>
    <text x="450" y="574" text-anchor="middle" font-family="Arial,sans-serif" font-size="20" fill="#dbeafe">${report.percentage}</text>
    <rect x="78" y="620" width="744" height="82" rx="18" fill="${statusFill}"/>
    <text x="450" y="670" text-anchor="middle" font-family="Arial,sans-serif" font-size="18" font-weight="700" fill="${statusColor}">Test ${report.status}</text>
    <text x="78" y="746" font-family="Arial,sans-serif" font-size="20" font-weight="800" fill="#334155">QUIZ STATS</text>
    <rect x="78" y="770" width="138" height="150" rx="16" fill="#f8fafc" stroke="#e2e8f0"/>
    <text x="147" y="806" text-anchor="middle" font-family="Arial,sans-serif" font-size="15" fill="#64748b">Attempted</text>
    <text x="147" y="866" text-anchor="middle" font-family="Arial,sans-serif" font-size="34" font-weight="800" fill="#2563eb">${report.attempted}</text>
    <rect x="229" y="770" width="138" height="150" rx="16" fill="#f8fafc" stroke="#e2e8f0"/>
    <text x="298" y="806" text-anchor="middle" font-family="Arial,sans-serif" font-size="15" fill="#64748b">Skipped</text>
    <text x="298" y="866" text-anchor="middle" font-family="Arial,sans-serif" font-size="34" font-weight="800" fill="#d97706">${report.skipped}</text>
    <rect x="380" y="770" width="138" height="150" rx="16" fill="#f8fafc" stroke="#e2e8f0"/>
    <text x="449" y="806" text-anchor="middle" font-family="Arial,sans-serif" font-size="15" fill="#64748b">Correct</text>
    <text x="449" y="866" text-anchor="middle" font-family="Arial,sans-serif" font-size="34" font-weight="800" fill="#16a34a">${report.correct}</text>
    <rect x="531" y="770" width="138" height="150" rx="16" fill="#f8fafc" stroke="#e2e8f0"/>
    <text x="600" y="806" text-anchor="middle" font-family="Arial,sans-serif" font-size="15" fill="#64748b">Incorrect</text>
    <text x="600" y="866" text-anchor="middle" font-family="Arial,sans-serif" font-size="34" font-weight="800" fill="#dc2626">${report.incorrect}</text>
    <rect x="682" y="770" width="140" height="150" rx="16" fill="#f8fafc" stroke="#e2e8f0"/>
    <text x="752" y="806" text-anchor="middle" font-family="Arial,sans-serif" font-size="15" fill="#64748b">Total</text>
    <text x="752" y="866" text-anchor="middle" font-family="Arial,sans-serif" font-size="34" font-weight="800" fill="#334155">${quizQuestions.length}</text>
    <path d="M78 946h744" stroke="#e2e8f0" stroke-width="2"/>
    <text x="78" y="988" font-family="Arial,sans-serif" font-size="16" fill="#64748b">Started: <tspan font-weight="700" fill="#334155">${report.start}</tspan></text>
    <text x="78" y="1024" font-family="Arial,sans-serif" font-size="16" fill="#64748b">Finished: <tspan font-weight="700" fill="#334155">${report.end}</tspan></text>
  </svg>`;
    const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const filename =
      quizStudentName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "student";
    link.href = url;
    link.download = filename + "-quiz-report.svg";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
  }

  $(document).on("click", "#quiz-report-download", downloadQuizReport);

  function restartQuizForStudent() {
    clearInterval(quizTimerId);
    if (quizLevel) safeRemoveStorage(getQuizStorageKey(quizLevel));
    quizQuestions = [];
    quizResponses = [];
    quizIndex = 0;
    quizPage = 0;
    quizScore = 0;
    quizTimeRemaining = QUIZ_SECONDS_PER_QUESTION;
    quizPaused = false;
    quizAnswered = false;
    quizSelectedIndex = null;
    quizStudentName = "";
    quizFatherName = "";
    quizStartedAt = null;
    quizCompletionStatus = "completed";
    $("#quiz-student-form")[0].reset();
    $("#quiz-result, #quiz-body").hide();
    $("#quiz-student-form").show();
    $("#quiz-student-name").trigger("focus");
  }

  $(document).on("click", "#quiz-restart-end", restartQuizForStudent);

  /*  TUTORIAL  BLOG  */

  globalThis.QuizFeature = {
    render,
    persistOnPageHide() {
      clearInterval(quizTimerId);
      quizTimerId = null;
      persistQuizSession();
    },
  };
})();

