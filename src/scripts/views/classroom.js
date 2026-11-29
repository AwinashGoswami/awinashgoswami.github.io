// Classroom pages share their breadcrumb and layout markup.
globalThis.ClassroomView = {
  label(level) {
    const meta = CATEGORY_META[level];
    let board = "";

    if (level.endsWith("-federal-board")) {
      board = "Federal Board";
    } else if (level.endsWith("-sindh-board")) {
      board = "Sindh Board";
    }

    if (!board) {
      return meta.label;
    }

    return board + " " + meta.label;
  },

  breadcrumb(level, title) {
    return `<div class="breadcrumb-custom">
      <a href="/">Home</a><span>/</span>
      <a href="/classroom?level=${encodeURIComponent(level)}">${CSHtml.escape(this.label(level))}</a><span>/</span>
      <strong>${CSHtml.escape(title)}</strong>
    </div>`;
  },

  render(level) {
    const meta = CATEGORY_META[level];
    const levelLabel = this.label(level);
    const boardLabel = level.endsWith("-sindh-board")
        ? "Sindh Board"
        : level.endsWith("-federal-board")
          ? "Federal Board"
          : meta.label;
    return `
        <div class="section-wrap classroom-page">
        <div class="container">
          <div class="breadcrumb-custom">
              <a href="/">Home</a><span>/</span><strong>${CSHtml.escape(levelLabel)}</strong>
          </div>
            <section class="classroom-hero ${CSHtml.escape(meta.colorClass)}">
              <div class="classroom-hero-copy">
                <span class="classroom-eyebrow"><i class="bi ${CSHtml.escape(meta.icon)}" aria-hidden="true"></i>${CSHtml.escape(boardLabel)} learning path</span>
                <h1>${CSHtml.escape(meta.label)} Computer Science</h1>
                <p>${CSHtml.escape(meta.desc)}</p>
                <div class="classroom-hero-details">
                  <span><i class="bi bi-journal-check" aria-hidden="true"></i> Guided study resources</span>
                  <span><i class="bi bi-lightning-charge" aria-hidden="true"></i> Learn at your own pace</span>
                </div>
            </div>
              <div class="classroom-hero-art" aria-hidden="true">
                <span class="classroom-art-orbit classroom-art-orbit-one"></span>
                <span class="classroom-art-orbit classroom-art-orbit-two"></span>
                <span class="classroom-art-card classroom-art-card-top"><i class="bi bi-code-slash"></i></span>
                <span class="classroom-art-book"><i class="bi bi-book-half"></i></span>
                <span class="classroom-art-card classroom-art-card-bottom"><i class="bi bi-stars"></i></span>
              </div>
            </section>
            <section class="classroom-resources" aria-labelledby="classroom-resources-title">
              <div class="classroom-resources-heading">
                <div>
                  <span class="classroom-section-kicker">Your next step</span>
                  <h2 id="classroom-resources-title">Choose how you want to learn</h2>
                </div>
                <p>Build your understanding, then put it into practice.</p>
              </div>
              <div class="classroom-resource-grid">
                <a href="/notes?level=${encodeURIComponent(level)}" class="classroom-resource-card classroom-resource-notes">
                  <div class="classroom-resource-top">
                    <span class="classroom-resource-icon"><i class="bi bi-journal-richtext" aria-hidden="true"></i></span>
                    <span class="classroom-resource-number">01</span>
                  </div>
                  <span class="classroom-resource-label">Read &amp; revise</span>
                  <h3>Study Notes</h3>
                  <p>Explore chapter guides and topic explanations, with downloadable PDFs where available.</p>
                  <span class="classroom-resource-link">Explore study notes <i class="bi bi-arrow-up-right" aria-hidden="true"></i></span>
            </a>
                <a href="/quiz?level=${encodeURIComponent(level)}" class="classroom-resource-card classroom-resource-quiz">
                  <div class="classroom-resource-top">
                    <span class="classroom-resource-icon"><i class="bi bi-patch-question" aria-hidden="true"></i></span>
                    <span class="classroom-resource-number">02</span>
                  </div>
                  <span class="classroom-resource-label">Practice &amp; progress</span>
                  <h3>Practice Quiz</h3>
                  <p>Check your understanding with timed questions, instant feedback, and a personal report card.</p>
                  <span class="classroom-resource-link">Start a practice quiz <i class="bi bi-arrow-up-right" aria-hidden="true"></i></span>
            </a>
              </div>
            </section>
          </div>
        </div>
      </div>
    `;
  },
};
