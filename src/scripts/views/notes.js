// Return the notes-page markup; the feature module wires up its controls.
globalThis.NotesView = {
  render(levelMeta, levelClass) {
    return `
      <div class="notes-app">
        <section class="layout">
          <aside class="sidebar" id="sidebar" aria-label="Study topics">
            <div class="sidebar-top">
              <div>
                <span class="sidebar-badge" id="sidebar-level-badge">O Level</span>
              </div>
              <button class="sidebar-close" id="sidebar-close" aria-label="Close sidebar">&times;</button>
            </div>
            <div class="sidebar-scroll" id="sidebar-list"></div>
          </aside>
          <section class="content-area">
            <button class="btn btn-outline-secondary mobile-toggle" id="mobile-sidebar-toggle" aria-controls="sidebar" aria-expanded="false">
              <i class="bi bi-list me-2" aria-hidden="true"></i>Topics
            </button>
            <header class="content-header">
              <h1 id="content-title">Study notes</h1>
              <nav class="topic-navigation" aria-label="Navigate between topics">
                <button class="topic-nav-button" id="prev-topic" type="button">
                  <i class="bi bi-arrow-left" aria-hidden="true"></i><span>Previous</span>
                </button>
                <button class="topic-nav-button topic-nav-button-primary" id="next-topic" type="button">
                  <span>Next topic</span><i class="bi bi-arrow-right" aria-hidden="true"></i>
                </button>
              </nav>
            </header>
            <article class="topic-panel" aria-live="polite">
              <div id="topic-content"></div>
            </article>
          </section>
        </section>
        <div class="sidebar-overlay" id="sidebar-overlay"></div>
        <button class="back-to-top" id="notes-back-to-top" type="button" aria-label="Back to top" title="Back to top" hidden>
          <i class="bi bi-arrow-up" aria-hidden="true"></i>
        </button>
      </div>
    `;
  },

  renderPdfUnavailable() {
    return `
      <div class="topic-unavailable">
        <span class="topic-unavailable-icon"><i class="bi bi-file-earmark-pdf" aria-hidden="true"></i></span>
        <h2>Notes are being prepared</h2>
        <p>The PDF for this topic is not available yet. Choose another topic from the course contents or check back later.</p>
      </div>
    `;
  },

  renderTextContent(content, sourcePdfUrl = "") {
    const sourceLink = sourcePdfUrl
      ? `<div class="study-note-source"><i class="bi bi-file-earmark-pdf" aria-hidden="true"></i><span class="study-note-source-copy"><a href="${CSHtml.escape(sourcePdfUrl)}" target="_blank" rel="noopener noreferrer">Open original PDF</a> <span>for diagrams and layout reference</span></span></div>`
      : "";
    return `<div class="study-note-content">${sourceLink}${content}</div>`;
  },

  renderPdfViewer(url, title, sourceUrl = url) {
    return `
      <div class="pdf-viewer-shell">
        <div class="pdf-toolbar">
          <div class="pdf-toolbar-title">
            <i class="bi bi-file-earmark-pdf" aria-hidden="true"></i>
            <span>PDF study notes</span>
          </div>
          <div class="pdf-toolbar-actions">
            <a class="pdf-action-btn" href="${CSHtml.escape(sourceUrl)}" target="_blank" rel="noopener noreferrer">
              <i class="bi bi-box-arrow-up-right" aria-hidden="true"></i> Open in new tab
            </a>
            <a class="pdf-action-btn pdf-action-btn-primary" href="${CSHtml.escape(sourceUrl)}" download>
              <i class="bi bi-download" aria-hidden="true"></i> Download
            </a>
          </div>
        </div>
        <div class="pdf-embed-wrap">
          <iframe class="pdf-embed-frame" src="${CSHtml.escape(url)}" title="${CSHtml.escape(title)} PDF" loading="lazy" allow="fullscreen"></iframe>
        </div>
      </div>
    `;
  },
};
