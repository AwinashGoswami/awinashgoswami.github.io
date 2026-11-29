// Keep quiz page structure separate from timer, scoring, and report behavior.
globalThis.QuizView = {
  renderUnavailableMessage() {
    return '<p class="text-danger" role="alert">Quiz questions are unavailable for this classroom.</p>';
  },

  renderPauseButton(isPaused) {
    if (isPaused) {
      return '<i class="bi bi-play-fill me-1"></i><span>Resume</span>';
    }
    return '<i class="bi bi-pause-fill me-1"></i><span>Pause</span>';
  },

  renderCompletionStatus(isStopped) {
    const icon = isStopped ? "bi-pause-circle-fill" : "bi-check-circle-fill";
    const label = isStopped ? "stopped early" : "completed";
    return `<i class="bi ${icon}"></i> Test ${label}`;
  },

  render(levelTitle, breadcrumb, questionCount, levelSubtitle) {
    return `
      <div class="section-wrap quiz-page">
        <div class="container">
          ${breadcrumb}
          <section class="quiz-intro-panel">
            <div class="quiz-intro-copy">
              <span class="quiz-intro-eyebrow"><i class="bi bi-lightning-charge-fill" aria-hidden="true"></i> Practice &amp; progress</span>
              <h1>${CSHtml.escape(levelTitle)} Practice Quiz</h1>
              <p>${CSHtml.escape(levelSubtitle || "Strengthen your computer science knowledge with focused practice.")}</p>
              <div class="quiz-intro-stats">
                <div><strong>${Number(questionCount) || 0}</strong><span>Questions</span></div>
                <div><strong>30<span class="quiz-stat-unit"> sec</span></strong><span>Per question</span></div>
                <div><strong><i class="bi bi-check2-circle" aria-hidden="true"></i></strong><span>Instant feedback</span></div>
              </div>
            </div>
            <div class="quiz-intro-art" aria-hidden="true">
              <span class="quiz-art-ring"></span>
              <span class="quiz-art-spark quiz-art-spark-one"><i class="bi bi-stars"></i></span>
              <span class="quiz-art-spark quiz-art-spark-two"><i class="bi bi-lightning-charge-fill"></i></span>
              <span class="quiz-art-check"><i class="bi bi-check-lg"></i></span>
            </div>
          </section>
          <form class="quiz-student-card" id="quiz-student-form" style="display:none;">
            <div class="quiz-student-icon"><i class="bi bi-person-hearts"></i></div>
            <p class="quiz-student-eyebrow">Make it yours</p>
            <h2>Ready to begin?</h2>
            <p class="quiz-student-copy">Enter your details to personalize your quiz and report card.</p>
            <label for="quiz-student-name">Student name</label>
            <input class="form-control" id="quiz-student-name" name="studentName" type="text" maxlength="80" autocomplete="name" required />
            <label for="quiz-father-name">Father's name</label>
            <input class="form-control" id="quiz-father-name" name="fatherName" type="text" maxlength="80" autocomplete="off" required />
            <button class="btn-primary-custom" type="submit"><i class="bi bi-stars me-2"></i>Start Quiz</button>
          </form>
          <div id="quiz-body" style="display:none;">
            <div class="quiz-card">
              <div class="d-flex justify-content-between align-items-center mb-1">
                <span class="quiz-progress-label" id="quiz-q-label"></span>
                <span class="quiz-score-badge" id="quiz-score-badge">Score: 0 / 0</span>
              </div>
              <div class="quiz-timer-row mb-3">
                <div class="quiz-timer-track" role="progressbar" aria-label="Time left for this question" aria-valuemin="0" aria-valuemax="30" aria-valuenow="30">
                  <div class="quiz-timer-bar" id="quiz-timer-bar"></div>
                </div>
                <span class="quiz-timer" id="quiz-timer" aria-live="polite">30s</span>
              </div>
              <div class="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
                <span class="quiz-page-indicator" id="quiz-page-indicator">Page 1 of 1</span>
              </div>
              <div class="quiz-progress mb-4"><div class="quiz-progress-bar" id="quiz-progress-bar" style="width:0%"></div></div>
              <p class="quiz-question" id="quiz-question"></p>
              <div id="quiz-options"></div>
              <div class="quiz-feedback" id="quiz-feedback"></div>
              <div class="quiz-action-row">
                <div class="quiz-action-controls">
                  <button class="btn-quiz-restart" id="quiz-restart" type="button"><i class="bi bi-arrow-counterclockwise"></i><span>Restart</span></button>
                  <button class="btn-quiz-pause" id="quiz-pause" type="button" aria-pressed="false"><i class="bi bi-pause-fill me-1"></i><span>Pause</span></button>
                  <button class="btn-quiz-stop" id="quiz-stop" type="button"><i class="bi bi-stop-circle me-1"></i>Stop</button>
                </div>
                <div class="quiz-action-next">
                  <button class="btn-next" id="quiz-next" style="display:none;">Next<i class="bi bi-arrow-right ms-1"></i></button>
                </div>
              </div>
            </div>
            <div class="mt-3 text-center" id="quiz-pagination"></div>
          </div>
          <div class="quiz-report-shell" id="quiz-result" style="display:none;">
            <article class="quiz-report-card" id="quiz-report-card">
              <header class="quiz-report-header">
                <div class="quiz-report-header-copy">
                  <span class="quiz-report-ribbon"><i class="bi bi-stars" aria-hidden="true"></i> Quiz report</span>
                  <p class="quiz-report-kicker">YOUR RESULTS ARE READY</p>
                  <h3>Results for <span id="quiz-report-student"></span></h3>
                  <p class="quiz-report-message" id="quiz-report-message"></p>
                </div>
                <div class="quiz-report-trophy" aria-hidden="true"><i class="bi bi-trophy-fill"></i></div>
              </header>
              <div class="quiz-report-body">
                <div class="quiz-report-details">
                  <div class="quiz-report-student-line"><i class="bi bi-person-hearts" aria-hidden="true"></i><span>Father: <strong id="quiz-report-father"></strong></span></div>
                  <div class="quiz-report-class"><i class="bi bi-mortarboard-fill" aria-hidden="true"></i><span id="quiz-report-class"></span></div>
                  <div class="quiz-report-status" id="quiz-report-status"></div>
                </div>
                <div class="quiz-report-score-panel">
                  <div>
                    <span>YOUR SCORE</span>
                    <strong id="quiz-result-score"></strong>
                    <small id="quiz-result-pct"></small>
                  </div>
                  <i class="bi bi-award-fill" aria-hidden="true"></i>
                </div>
                <div class="quiz-report-stats">
                  <div class="quiz-report-stat"><i class="bi bi-check2-circle" aria-hidden="true"></i><span>Attempted</span><strong id="quiz-report-attempted"></strong></div>
                  <div class="quiz-report-stat"><i class="bi bi-skip-forward-circle" aria-hidden="true"></i><span>Skipped</span><strong id="quiz-report-skipped"></strong></div>
                  <div class="quiz-report-stat"><i class="bi bi-check-circle-fill" aria-hidden="true"></i><span>Correct</span><strong id="quiz-report-correct"></strong></div>
                  <div class="quiz-report-stat"><i class="bi bi-x-circle-fill" aria-hidden="true"></i><span>Incorrect</span><strong id="quiz-report-incorrect"></strong></div>
                  <div class="quiz-report-stat"><i class="bi bi-question-circle" aria-hidden="true"></i><span>Total questions</span><strong id="quiz-report-total"></strong></div>
                </div>
                <div class="quiz-report-times">
                  <p><i class="bi bi-play-circle-fill" aria-hidden="true"></i><span>Started</span><strong id="quiz-report-start-time"></strong></p>
                  <p><i class="bi bi-flag-fill" aria-hidden="true"></i><span>Finished</span><strong id="quiz-report-end-time"></strong></p>
                </div>
                <div class="quiz-report-actions">
                  <button class="btn-primary-custom" id="quiz-report-download" type="button"><i class="bi bi-download me-2" aria-hidden="true"></i>Download report card</button>
                  <button class="btn-nav" id="quiz-restart-end" type="button"><i class="bi bi-arrow-counterclockwise me-1" aria-hidden="true"></i>Try Again</button>
                </div>
              </div>
            </article>
          </div>
        </div>
      </div>
    `;
  },
};
