import '../shared/html.js';
import '../data/test-preparation.js';

(function () {
  const PAGE_SIZE = 10;
  const subjects = window.TEST_PREP_SUBJECTS || [];
  const params = new URLSearchParams(window.location.search);
  const requestedSubject = params.get('subject');
  const subject = subjects.find((item) => item.id === requestedSubject) || subjects[0];
  const target = document.getElementById('main-content');

  if (!subject) {
    window.CSHtml.renderRouteNotice(
      target,
      'Test-preparation questions are not available yet.',
      'warning',
      { href: '/', label: 'Go to Home' },
    );
    return;
  }

  const totalPages = Math.ceil(subject.questions.length / PAGE_SIZE);
  const requestedPage = Number.parseInt(params.get('page') || '1', 10);
  const page = Number.isInteger(requestedPage)
    ? Math.min(Math.max(requestedPage, 1), totalPages)
    : 1;
  const subjectUrl = (subjectId, pageNumber) =>
    `/test-preparation/?subject=${encodeURIComponent(subjectId)}&page=${pageNumber}`;
  const escape = window.CSHtml.escape;
  const startIndex = (page - 1) * PAGE_SIZE;
  const questions = subject.questions.slice(startIndex, startIndex + PAGE_SIZE);

  function renderQuestion(question, index) {
    const questionNumber = startIndex + index + 1;
    const questionId = `${subject.id}-q${questionNumber}`;
    const choices = question.opts.map((option, optionIndex) => `
      <label class="test-prep-choice" for="${questionId}-option-${optionIndex}">
        <input
          id="${questionId}-option-${optionIndex}"
          type="radio"
          name="${questionId}"
          value="${optionIndex}"
          aria-describedby="${questionId}-feedback"
        />
        <span class="test-prep-choice-letter" aria-hidden="true">${String.fromCharCode(65 + optionIndex)}</span>
        <span>${escape(option)}</span>
      </label>
    `).join('');

    return `
      <article class="test-prep-question" data-question-index="${startIndex + index}">
        <h2 class="test-prep-question-title" id="${questionId}-title">
          <span>Question ${questionNumber}</span>
          <span>${escape(question.q)}</span>
        </h2>
        <div class="test-prep-question-answers">
          <div class="test-prep-choices" role="radiogroup" aria-labelledby="${questionId}-title">${choices}</div>
          <span class="visually-hidden" id="${questionId}-feedback" role="status" aria-live="polite"></span>
        </div>
      </article>
    `;
  }

  function renderQuestionRows() {
    const rows = [];
    for (let index = 0; index < questions.length; index += 2) {
      rows.push(`
        <div class="test-prep-question-row">
          ${renderQuestion(questions[index], index)}
          ${questions[index + 1] ? renderQuestion(questions[index + 1], index + 1) : ''}
        </div>
      `);
    }
    return rows.join('');
  }

  function renderPagination() {
    const previousPage = page - 1;
    const nextPage = page + 1;
    const numberLinks = Array.from({ length: totalPages }, (_, index) => {
      const pageNumber = index + 1;
      return `<a class="test-prep-page-link${pageNumber === page ? ' active' : ''}" href="${subjectUrl(subject.id, pageNumber)}"${pageNumber === page ? ' aria-current="page"' : ''}>${pageNumber}</a>`;
    }).join('');

    return `
      <nav class="test-prep-pagination" aria-label="Question pages">
        ${previousPage >= 1
          ? `<a class="topic-nav-button" href="${subjectUrl(subject.id, previousPage)}" rel="prev"><i class="bi bi-arrow-left" aria-hidden="true"></i> Previous</a>`
          : '<span class="topic-nav-button is-disabled" aria-disabled="true"><i class="bi bi-arrow-left" aria-hidden="true"></i> Previous</span>'}
        <div class="test-prep-page-numbers">${numberLinks}</div>
        ${nextPage <= totalPages
          ? `<a class="topic-nav-button topic-nav-button-primary" href="${subjectUrl(subject.id, nextPage)}" rel="next">Next <i class="bi bi-arrow-right" aria-hidden="true"></i></a>`
          : '<span class="topic-nav-button topic-nav-button-primary is-disabled" aria-disabled="true">Next <i class="bi bi-arrow-right" aria-hidden="true"></i></span>'}
      </nav>
    `;
  }

  window.CSHtml.replaceContents(target, `
    <div class="notes-app test-prep-app">
      <section class="layout">
        <aside class="sidebar" id="test-prep-sidebar" aria-label="Test-preparation subjects">
          <div class="sidebar-top">
            <span class="sidebar-badge">Subjects</span>
            <button class="sidebar-close" id="test-prep-sidebar-close" type="button" aria-label="Close subjects">&times;</button>
          </div>
          <nav class="sidebar-scroll" aria-label="Choose a subject">
            ${subjects.map((item) => `
              <a
                class="topic-item${item.id === subject.id ? ' active' : ''}"
                href="${subjectUrl(item.id, 1)}"
                ${item.id === subject.id ? 'aria-current="page"' : ''}
              >
                <span>${escape(item.title)}</span>
                <i class="bi bi-chevron-right" aria-hidden="true"></i>
              </a>
            `).join('')}
          </nav>
        </aside>
        <section class="content-area">
          <button class="btn btn-outline-secondary mobile-toggle" id="test-prep-sidebar-toggle" type="button" aria-controls="test-prep-sidebar" aria-expanded="false">
            <i class="bi bi-list me-2" aria-hidden="true"></i>Subjects
          </button>
          <header class="content-header">
            <div>
              <h1>${escape(subject.title)}</h1>
            </div>
            <span class="test-prep-count">${subject.questions.length} questions</span>
          </header>
          <div class="test-prep-page-summary" aria-live="polite">
            Showing questions ${startIndex + 1}–${startIndex + questions.length} of ${subject.questions.length}
          </div>
          <div class="test-prep-question-list">
            ${renderQuestionRows()}
          </div>
          ${renderPagination()}
        </section>
      </section>
      <div class="sidebar-overlay" id="test-prep-sidebar-overlay"></div>
    </div>
  `);

  const sidebar = document.getElementById('test-prep-sidebar');
  const sidebarToggle = document.getElementById('test-prep-sidebar-toggle');
  const sidebarClose = document.getElementById('test-prep-sidebar-close');
  const sidebarOverlay = document.getElementById('test-prep-sidebar-overlay');

  function setSidebarOpen(isOpen) {
    sidebar.classList.toggle('open', isOpen);
    sidebarToggle.setAttribute('aria-expanded', String(isOpen));
    sidebarOverlay.classList.toggle('visible', isOpen);
  }

  sidebarToggle.addEventListener('click', () => setSidebarOpen(true));
  sidebarClose.addEventListener('click', () => setSidebarOpen(false));
  document.addEventListener('click', (event) => {
    if (
      !sidebar.classList.contains('open') ||
      sidebar.contains(event.target) ||
      sidebarToggle.contains(event.target)
    ) return;
    setSidebarOpen(false);
  });

  target.addEventListener('change', (event) => {
    if (!event.target.matches('.test-prep-question input[type="radio"]')) return;
    const questionCard = event.target.closest('.test-prep-question');
    const question = subject.questions[Number(questionCard.dataset.questionIndex)];
    const feedback = questionCard.querySelector('[role="status"]');
    const selectedIndex = Number(event.target.value);
    const isCorrect = selectedIndex === question.ans;
    const correctAnswer = isCorrect
      ? ''
      : ` The correct answer is ${question.opts[question.ans]}.`;
    feedback.textContent = `${isCorrect ? 'Correct.' : 'Not quite.'}${correctAnswer} ${question.explanation}`;
    feedback.classList.toggle('is-correct', isCorrect);
    feedback.classList.toggle('is-incorrect', !isCorrect);
    feedback.hidden = false;

    questionCard.querySelectorAll('.test-prep-choice').forEach((choice, index) => {
      choice.classList.toggle('is-incorrect', !isCorrect && index === selectedIndex);
      choice.classList.toggle('is-correct', isCorrect && index === question.ans);
    });
  });
})();
