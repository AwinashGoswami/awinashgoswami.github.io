(() => {
// Notes-page state stays private to this feature module.
let currentLevel = "o-level";
let currentTopic = "";
let currentNotes = {};
let currentTopicList = [];

let sidebar;
let sidebarList;
let sidebarBadge;
let sidebarDownloadAll;
let contentTitle;
let topicContent;
let prevButton;
let nextButton;
let mobileToggle;
let closeSidebar;
let overlay;
let backToTopButton;
let pdfRequestId = 0;

const NotesFeature = {
  render(level) {
    const requestedLevel = new URLSearchParams(window.location.search).get("level");
    currentLevel = level || requestedLevel || "o-level";
    const levelMeta = CATEGORY_META[currentLevel] || { label: "O Level" };
    let levelClass = "level-o";
    if (currentLevel === "a-level") {
      levelClass = "level-a";
    }
    CSHtml.replaceContents(
      document.getElementById("main-content"),
      NotesView.render(levelMeta, levelClass),
    );
    initNotesPage(currentLevel);
  },
};
globalThis.NotesFeature = NotesFeature;

function initNotesPage(level) {
  sidebar = document.getElementById("sidebar");
  sidebarList = document.getElementById("sidebar-list");
  sidebarBadge = document.getElementById("sidebar-level-badge");
  sidebarDownloadAll = document.getElementById("sidebar-download-all");
  contentTitle = document.getElementById("content-title");
  topicContent = document.getElementById("topic-content");
  prevButton = document.getElementById("prev-topic");
  nextButton = document.getElementById("next-topic");
  mobileToggle = document.getElementById("mobile-sidebar-toggle");
  closeSidebar = document.getElementById("sidebar-close");
  overlay = document.getElementById("sidebar-overlay");
  backToTopButton = document.getElementById("notes-back-to-top");

  attachSidebarControls();
  attachTopicNavigation();
  attachBackToTop();
  setLevel(level || currentLevel || "o-level");
}

function attachSidebarControls() {
  if (mobileToggle) {
    mobileToggle.addEventListener("click", () => {
      sidebar.classList.add("open");
      overlay.classList.add("active");
      mobileToggle.setAttribute("aria-expanded", "true");
      const firstTopic = sidebar.querySelector(".sidebar-section-toggle, .sidebar-topic-toggle, .topic-item");
      if (firstTopic) firstTopic.focus();
    });
  }

  if (sidebarDownloadAll) {
    sidebarDownloadAll.addEventListener("click", downloadAllSidebarPdfs);
  }

  if (closeSidebar) {
    closeSidebar.addEventListener("click", () => {
      hideMobileSidebar();
    });
  }

  if (overlay) {
    overlay.addEventListener("click", () => {
      hideMobileSidebar();
    });
  }

  document.addEventListener("keydown", (event) => {
    if (!sidebar || !sidebar.classList.contains("open")) return;
    if (event.key === "Escape") {
      event.preventDefault();
      hideMobileSidebar();
      return;
    }
    if (event.key === "Tab") {
      const focusable = Array.from(
        sidebar.querySelectorAll("button:not([disabled]), a[href], [tabindex]:not([tabindex='-1'])"),
      ).filter((element) => !element.hidden);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });
}

function hideMobileSidebar() {
  if (!sidebar || !overlay) return;
  const wasOpen = sidebar.classList.contains("open");
  sidebar.classList.remove("open");
  overlay.classList.remove("active");
  if (mobileToggle) {
    mobileToggle.setAttribute("aria-expanded", "false");
    if (wasOpen) mobileToggle.focus();
  }
}

function attachTopicNavigation() {
  if (prevButton) {
    prevButton.addEventListener("click", () => {
      navigateTopic(-1);
    });
  }

  if (nextButton) {
    nextButton.addEventListener("click", () => {
      navigateTopic(1);
    });
  }
}

function attachBackToTop() {
  if (!backToTopButton) return;
  backToTopButton.addEventListener("click", () => {
    window.scrollTo({
      top: 0,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  });
  updateBackToTopVisibility();
}

function updateBackToTopVisibility() {
  if (!backToTopButton) return;
  backToTopButton.hidden = window.scrollY < Math.max(400, window.innerHeight * 0.6);
}

function setLevel(levelKey) {
  if (!CLASSROOM_NOTES[levelKey]) {
    return;
  }

  currentLevel = levelKey;
  const levelConfig = CLASSROOM_NOTES[levelKey];

  if (sidebarBadge) {
    sidebarBadge.textContent = levelConfig.title;
  }

  // Load the topic data before building the sidebar and selecting a topic.
  fetchNotes(levelConfig.json).then(() => {
    buildSidebar(levelConfig.sections);
    const requestedTopic = new URLSearchParams(window.location.search).get("topic");
    currentTopic = currentTopicList.some((topic) => topic.id === requestedTopic)
      ? requestedTopic
      : currentTopicList[0]?.id || "";
    renderTopic();
  });
}

function buildSidebar(sections) {
  if (!sidebarList) return;
  sidebarList.replaceChildren();
  currentTopicList = [];
  let hasExpandedSection = false;
  let hasExpandedTopicGroup = false;

  sections.forEach((section) => {
    if (!section.topics || !section.topics.length) {
      return;
    }

    const group = document.createElement("div");
    group.className = "group";
    const sectionToggle = document.createElement("button");
    sectionToggle.type = "button";
    sectionToggle.className = "sidebar-section-toggle";
    const expanded = !hasExpandedSection;
    sectionToggle.setAttribute("aria-expanded", String(expanded));
    const topicList = document.createElement("div");
    topicList.className = "sidebar-topic-list";
    topicList.hidden = !expanded;
    sectionToggle.addEventListener("click", () => {
      const shouldExpand = sectionToggle.getAttribute("aria-expanded") !== "true";
      if (shouldExpand) {
        sidebarList.querySelectorAll(".group > .sidebar-section-toggle").forEach((otherToggle) => {
          if (otherToggle === sectionToggle) return;
          otherToggle.setAttribute("aria-expanded", "false");
          otherToggle.nextElementSibling.hidden = true;
        });
      }
      sectionToggle.setAttribute("aria-expanded", String(shouldExpand));
      topicList.hidden = !shouldExpand;
    });
    group.append(sectionToggle, topicList);
    section.topics.forEach((topic) => {
      if (typeof topic === "string") {
        const noteData = currentNotes[topic];
        if (resolveTopicPdfUrl(noteData)) {
          addTopicItem(
            { key: topic, title: noteData.title || topic, data: noteData },
            topicList,
            "sidebar-unit-item",
          );
        } else if (Array.isArray(noteData && noteData.topics) && noteData.topics.length) {
          const nestedTopics = noteData.topics.map((nestedTopic) => {
            if (typeof nestedTopic === "string") {
              return {
                key: nestedTopic,
                title: nestedTopic,
                data: currentNotes[nestedTopic],
              };
            }
            const topicTitle = nestedTopic.title || nestedTopic.key;
            if (!topicTitle) {
              return null;
            }
            return {
              key: nestedTopic.key || topicTitle,
              title: topicTitle,
              data: nestedTopic,
            };
          }).filter(Boolean);
          const expandedTopicGroup = !hasExpandedTopicGroup;
          addTopicGroup(
            { title: noteData.title || topic, children: nestedTopics },
            topicList,
            expandedTopicGroup,
          );
          hasExpandedTopicGroup = true;
        } else {
          addTopicItem(topic, topicList);
        }
      } else if (typeof topic === "object" && topic.title) {
        const expandedTopicGroup = !hasExpandedTopicGroup;
        addTopicGroup(topic, topicList, expandedTopicGroup);
        hasExpandedTopicGroup = true;
      }
    });

    sidebarList.appendChild(group);
    hasExpandedSection = true;
  });
}

function addTopicGroup(topic, container, expanded = true) {
  const topicGroup = document.createElement("div");
  topicGroup.className = "sidebar-topic-group";
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "sidebar-topic-toggle";
  toggle.setAttribute("aria-expanded", String(expanded));
  toggle.innerHTML = `<span>${CSHtml.escape(topic.title)}</span><i class="bi bi-chevron-down" aria-hidden="true"></i>`;
  const children = document.createElement("div");
  children.className = "sidebar-subtopic-list";
  children.hidden = !expanded;
  toggle.addEventListener("click", () => {
    const shouldExpand = toggle.getAttribute("aria-expanded") !== "true";
    if (shouldExpand) {
      sidebarList.querySelectorAll(".sidebar-topic-toggle").forEach((siblingToggle) => {
        if (siblingToggle === toggle) return;
        siblingToggle.setAttribute("aria-expanded", "false");
        siblingToggle.nextElementSibling.hidden = true;
      });
    }
    toggle.setAttribute("aria-expanded", String(shouldExpand));
    children.hidden = !shouldExpand;
  });
  (topic.children || []).forEach((child) => {
    if (typeof child === "string" || (child && (child.key || child.title))) {
      addTopicItem(child, children);
    }
  });
  topicGroup.append(toggle, children);
  container.appendChild(topicGroup);
}

function addTopicItem(topic, container, additionalClass = "") {
  const topicKey = typeof topic === "string" ? topic : (topic.key || topic.title);
  const topicLabel = typeof topic === "string" ? topic : (topic.title || topic.key);
  const topicEntry = {
    id: `${currentLevel}:${currentTopicList.length}`,
    key: topicKey,
    data: typeof topic === "string"
      ? currentNotes[topic] || resolveTopicData(topic)
      : topic.data || currentNotes[topicKey] || resolveTopicData(topicKey),
  };
  currentTopicList.push(topicEntry);
  const item = document.createElement("button");
  item.type = "button";
  item.className = `topic-item${additionalClass ? ` ${additionalClass}` : ""}`;
  item.dataset.topic = topicKey;
  item.dataset.topicId = topicEntry.id;
  item.setAttribute("aria-current", "false");

  const label = document.createElement("span");
  label.textContent = topicLabel;

  item.appendChild(label);

  item.addEventListener("click", () => {
    currentTopic = topicEntry.id;
    renderTopic();
    if (window.innerWidth < 900) hideMobileSidebar();
  });
  container.appendChild(item);
}

// Failed note-data requests are logged and leave the topic list usable.
async function fetchNotes(path) {
  if (topicContent) {
    CSHtml.replaceContents(topicContent, '<div role="status" aria-live="polite"><p>Loading study notes…</p></div>');
  }
  try {
    const fetchPath = path.startsWith("/") || path.startsWith("http") ? path : "/" + path;
    const response = await fetch(fetchPath);
    if (!response.ok) {
      throw new Error("Unable to fetch notes data");
    }
    currentNotes = await response.json();
  } catch (error) {
    currentNotes = {};
    console.warn("Notes data could not be loaded:", error);
    if (topicContent) {
      CSHtml.replaceContents(
        topicContent,
        '<div role="alert" class="topic-unavailable"><h2>Notes could not be loaded</h2><p>Check your connection and try again.</p><button type="button" class="topic-nav-button" id="retry-notes">Retry</button></div>',
      );
      const retry = document.getElementById("retry-notes");
      if (retry) {
        retry.addEventListener("click", () => setLevel(currentLevel), { once: true });
      }
    }
  }
}

function resolveTopicData(topicKey) {
  if (!topicKey) {
    return null;
  }

  if (currentNotes[topicKey]) {
    return currentNotes[topicKey];
  }

  for (const unitData of Object.values(currentNotes)) {
    if (!unitData || !Array.isArray(unitData.topics)) {
      continue;
    }

    for (const topic of unitData.topics) {
      if (typeof topic !== "object" || !topic) {
        continue;
      }
      if ((topic.key || topic.title) === topicKey) {
        return topic;
      }
    }
  }

  return null;
}

function resolveTopicPdfUrl(topicData) {
  // Note data files use several names for the PDF field.
  const candidates = [
    topicData && topicData.pdf,
    topicData && topicData.pdfUrl,
    topicData && topicData.file,
    topicData && topicData.filePath,
    topicData && topicData.url,
  ];

  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.toLowerCase().endsWith(".pdf")) {
      return candidate;
    }
  }

  return "";
}

async function downloadAllSidebarPdfs() {
  const downloads = [];
  const seen = new Set();
  currentTopicList.forEach((topic) => {
    const topicData = topic.data || resolveTopicData(topic.key) || {};
    const pdfUrl = resolveTopicPdfUrl(topicData);
    if (!pdfUrl) return;
    const absoluteUrl = toAbsolutePdfUrl(pdfUrl);
    if (!absoluteUrl || seen.has(absoluteUrl)) return;
    seen.add(absoluteUrl);
    downloads.push({
      url: absoluteUrl,
      name: getDownloadFileName(absoluteUrl, topicData.title || topic.key),
    });
  });

  if (!downloads.length) return;

  const usedNames = new Set();
  downloads.forEach((item) => {
    let name = item.name;
    if (usedNames.has(name)) {
      const base = name.replace(/\.pdf$/i, "");
      let index = 2;
      while (usedNames.has(`${base} (${index}).pdf`)) {
        index += 1;
      }
      name = `${base} (${index}).pdf`;
    }
    usedNames.add(name);
    item.name = name;
  });

  const files = [];
  for (const item of downloads) {
    try {
      const response = await fetch(item.url, { cache: "no-store" });
      if (!response.ok) continue;
      const buffer = await response.arrayBuffer();
      files.push({ name: item.name, data: buffer });
    } catch (error) {
      console.error("Failed to fetch PDF for zip:", item.url, error);
    }
  }

  if (!files.length) return;

  const zipBlob = createZipArchive(files);
  const link = document.createElement("a");
  const objectUrl = URL.createObjectURL(zipBlob);
  link.href = objectUrl;
  link.download = getZipFileName();
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

function getDownloadFileName(url, fallbackTitle) {
  let fileName = "";
  try {
    const parsedUrl = new URL(url);
    fileName = decodeURIComponent(parsedUrl.pathname.split("/").pop() || "");
  } catch (error) {
    fileName = (url || "").split("/").pop() || "";
  }
  if (!fileName.toLowerCase().endsWith(".pdf")) {
    fileName = `${(fallbackTitle || "note").replace(/[^a-z0-9]+/gi, "-")}.pdf`;
  }
  return fileName || "note.pdf";
}

function getZipFileName() {
  const label = sidebarBadge ? sidebarBadge.textContent.trim() : "notes";
  const safeLabel = label.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "");
  return `${safeLabel || "notes"}-all.zip`;
}

function createZipArchive(files) {
  const encoder = new TextEncoder();
  const fileEntries = [];
  let offset = 0;
  const localParts = [];

  files.forEach((file) => {
    const nameBytes = encoder.encode(file.name);
    const dataBytes = new Uint8Array(file.data);
    const crc = crc32(dataBytes);
    const header = new Uint8Array(30 + nameBytes.length);
    const view = new DataView(header.buffer);

    view.setUint32(0, 0x04034b50, true);
    view.setUint16(4, 20, true);
    view.setUint16(6, 0, true);
    view.setUint16(8, 0, true);
    view.setUint16(10, 0, true);
    view.setUint16(12, 0, true);
    view.setUint32(14, crc, true);
    view.setUint32(18, dataBytes.length, true);
    view.setUint32(22, dataBytes.length, true);
    view.setUint16(26, nameBytes.length, true);
    view.setUint16(28, 0, true);
    header.set(nameBytes, 30);

    localParts.push(header, dataBytes);
    fileEntries.push({
      nameBytes,
      crc,
      size: dataBytes.length,
      offset,
    });
    offset += header.length + dataBytes.length;
  });

  const centralParts = [];
  let centralSize = 0;
  fileEntries.forEach((entry) => {
    const header = new Uint8Array(46 + entry.nameBytes.length);
    const view = new DataView(header.buffer);
    view.setUint32(0, 0x02014b50, true);
    view.setUint16(4, 20, true);
    view.setUint16(6, 20, true);
    view.setUint16(8, 0, true);
    view.setUint16(10, 0, true);
    view.setUint16(12, 0, true);
    view.setUint16(14, 0, true);
    view.setUint32(16, entry.crc, true);
    view.setUint32(20, entry.size, true);
    view.setUint32(24, entry.size, true);
    view.setUint16(28, entry.nameBytes.length, true);
    view.setUint16(30, 0, true);
    view.setUint16(32, 0, true);
    view.setUint16(34, 0, true);
    view.setUint16(36, 0, true);
    view.setUint32(38, 0, true);
    view.setUint32(42, entry.offset, true);
    header.set(entry.nameBytes, 46);
    centralParts.push(header);
    centralSize += header.length;
  });

  const endHeader = new Uint8Array(22);
  const endView = new DataView(endHeader.buffer);
  endView.setUint32(0, 0x06054b50, true);
  endView.setUint16(4, 0, true);
  endView.setUint16(6, 0, true);
  endView.setUint16(8, files.length, true);
  endView.setUint16(10, files.length, true);
  endView.setUint32(12, centralSize, true);
  endView.setUint32(16, offset, true);
  endView.setUint16(20, 0, true);

  const totalSize =
    localParts.reduce((sum, part) => sum + part.length, 0) +
    centralParts.reduce((sum, part) => sum + part.length, 0) +
    endHeader.length;
  const output = new Uint8Array(totalSize);
  let cursor = 0;
  localParts.forEach((part) => {
    output.set(part, cursor);
    cursor += part.length;
  });
  centralParts.forEach((part) => {
    output.set(part, cursor);
    cursor += part.length;
  });
  output.set(endHeader, cursor);

  return new Blob([output], { type: "application/zip" });
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let crc = i;
    for (let j = 0; j < 8; j += 1) {
      crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
    }
    table[i] = crc >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function isMobileDevice() {
  const mobileUserAgent =
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
      navigator.userAgent,
    );

  return mobileUserAgent || window.matchMedia("(pointer: coarse)").matches;
}

function toAbsolutePdfUrl(pdfUrl) {
  if (!pdfUrl) {
    return "";
  }

  try {
    const rootPdf = pdfUrl.startsWith("/") || pdfUrl.startsWith("http") ? pdfUrl : "/" + pdfUrl; return new URL(rootPdf, window.location.origin).href;
  } catch (error) {
    return pdfUrl;
  }
}

function buildPdfViewerUrl(pdfUrl) {
  const absolutePdfUrl = toAbsolutePdfUrl(pdfUrl);
  if (!absolutePdfUrl) {
    return "";
  }

  return "https://docs.google.com/viewer?embedded=true&url=" + encodeURIComponent(absolutePdfUrl);
}

async function isPdfResourceAvailable(pdfUrl) {
  if (!pdfUrl) {
    return false;
  }

  if (pdfUrl.startsWith("data:")) {
    return true;
  }

  try {
    const rootPdf = pdfUrl.startsWith("/") || pdfUrl.startsWith("http") ? pdfUrl : "/" + pdfUrl; const headResponse = await fetch(rootPdf, {
      method: "HEAD",
      cache: "no-store",
    });
    if (headResponse.ok) {
      return true;
    }

    if (headResponse.status === 405 || headResponse.status === 403) {
      const getResponse = await fetch(rootPdf, {
        method: "GET",
        cache: "no-store",
      });
      return getResponse.ok;
    }

    return false;
  } catch (error) {
    try {
      const getResponse = await fetch(rootPdf, {
        method: "GET",
        cache: "no-store",
      });
      return getResponse.ok;
    } catch (secondError) {
      return false;
    }
  }
}

function showPdfUnavailableMessage() {
  if (!topicContent) {
    return;
  }
  CSHtml.replaceContents(topicContent, NotesView.renderPdfUnavailable());
}

function renderTopic() {
  const requestId = ++pdfRequestId;
  if (!currentTopicList.length) {
    return;
  }

  if (!currentTopicList.some((topic) => topic.id === currentTopic)) {
    currentTopic = currentTopicList[0].id;
  }
  const requestedTopic = currentTopic;
  const url = new URL(window.location.href);
  if (url.searchParams.get("topic") !== requestedTopic) {
    url.searchParams.set("topic", requestedTopic);
    window.history.replaceState(window.history.state, "", url);
  }
  const topicEntry = currentTopicList.find((topic) => topic.id === requestedTopic);

  const itemNodes = document.querySelectorAll(".topic-item");
  itemNodes.forEach((item) => {
    const isCurrent = item.dataset.topicId === requestedTopic;
    item.classList.toggle("active", isCurrent);
    item.setAttribute("aria-current", isCurrent ? "page" : "false");
  });
  syncSidebarToTopic(requestedTopic);
  updateBackToTopVisibility();

  const topicData = topicEntry.data || resolveTopicData(topicEntry.key) || {
    title: topicEntry.key,
    sections: [],
  };

  if (contentTitle) {
    contentTitle.textContent = topicData.title || topicEntry.key;
  }

  const pdfUrl = resolveTopicPdfUrl(topicData);

  if (pdfUrl) {
    isPdfResourceAvailable(pdfUrl).then((available) => {
      if (requestId !== pdfRequestId || currentTopic !== requestedTopic) {
        return;
      }
      if (!available) {
        showPdfUnavailableMessage();
        return;
      }

      const pdfTitle = topicData.title || topicEntry.key || "Study Notes";
      let viewerUrl = pdfUrl.startsWith("/") || pdfUrl.startsWith("http") ? pdfUrl : "/" + pdfUrl;
      if (isMobileDevice()) {
        viewerUrl = buildPdfViewerUrl(pdfUrl);
      }

      CSHtml.replaceContents(
        topicContent,
        NotesView.renderPdfViewer(viewerUrl, pdfTitle, toAbsolutePdfUrl(pdfUrl)),
      );
    }).catch(() => {
      if (requestId === pdfRequestId && currentTopic === requestedTopic) {
        showPdfUnavailableMessage();
      }
    });
  } else if (typeof topicData.content === "string" && topicData.content.trim()) {
    CSHtml.replaceContents(
      topicContent,
      NotesView.renderTextContent(topicData.content),
    );
    addResponsiveTableLabels(topicContent);
  } else {
    showPdfUnavailableMessage();
  }

  updateTopicNavigation();
}

function syncSidebarToTopic(topicKey) {
  if (!sidebarList) return;
  const topicItem = Array.from(sidebarList.querySelectorAll(".topic-item"))
    .find((item) => item.dataset.topicId === topicKey);
  if (!topicItem) return;

  let ancestor = topicItem.parentElement;
  while (ancestor && ancestor !== sidebarList) {
    if (ancestor.classList.contains("sidebar-subtopic-list")) {
      const toggle = ancestor.previousElementSibling;
      if (toggle && toggle.classList.contains("sidebar-topic-toggle")) {
        sidebarList.querySelectorAll(".sidebar-topic-toggle").forEach((otherToggle) => {
          if (otherToggle === toggle) return;
          otherToggle.setAttribute("aria-expanded", "false");
          otherToggle.nextElementSibling.hidden = true;
        });
        toggle.setAttribute("aria-expanded", "true");
        ancestor.hidden = false;
      }
    } else if (ancestor.classList.contains("sidebar-topic-list")) {
      const group = ancestor.parentElement;
      const toggle = group && group.querySelector(":scope > .sidebar-section-toggle");
      if (toggle) {
        sidebarList.querySelectorAll(".group > .sidebar-section-toggle").forEach((otherToggle) => {
          if (otherToggle === toggle) return;
          otherToggle.setAttribute("aria-expanded", "false");
          otherToggle.nextElementSibling.hidden = true;
        });
        toggle.setAttribute("aria-expanded", "true");
        ancestor.hidden = false;
      }
    }
    ancestor = ancestor.parentElement;
  }

  const scrollContainer = sidebarList;
  const containerBounds = scrollContainer.getBoundingClientRect();
  const itemBounds = topicItem.getBoundingClientRect();
  if (itemBounds.top < containerBounds.top) {
    scrollContainer.scrollTop -= containerBounds.top - itemBounds.top;
  } else if (itemBounds.bottom > containerBounds.bottom) {
    scrollContainer.scrollTop += itemBounds.bottom - containerBounds.bottom;
  }
}

function addResponsiveTableLabels(contentRoot) {
  contentRoot.querySelectorAll(".study-note-content table").forEach((table) => {
    if (!table.parentElement?.classList.contains("table-responsive")) {
      const wrapper = document.createElement("div");
      wrapper.className = "table-responsive study-note-table-wrap";
      wrapper.setAttribute("tabindex", "0");
      wrapper.setAttribute("aria-label", "Scrollable table");
      table.parentNode.insertBefore(wrapper, table);
      wrapper.appendChild(table);
    }

    table.removeAttribute("style");
    table.querySelectorAll("[style]").forEach((cell) => cell.removeAttribute("style"));
    table.classList.add(
      "table",
      "table-bordered",
      "table-sm",
      "align-middle",
      "study-note-table",
    );
    table.classList.remove("table-hover");

    const headerRow = table.querySelector("thead tr:last-child")
      || Array.from(table.rows).find((row) =>
        Array.from(row.cells).some((cell) => cell.tagName === "TH")
      );
    if (!headerRow) return;

    const labels = Array.from(headerRow.cells, (cell) => cell.textContent.trim());
    const bodyRows = Array.from(table.rows).filter((row) => row !== headerRow);
    if (!labels.length || !bodyRows.length) return;

    table.classList.add("study-note-table-responsive");
    table.setAttribute("role", "table");
    table.querySelectorAll("thead, tbody, tfoot").forEach((group) => {
      group.setAttribute("role", "rowgroup");
    });
    const rowGroups = [];
    const occupiedUntil = [];
    const rows = Array.from(table.rows);
    rows.forEach((row, rowIndex) => {
      row.setAttribute("role", "row");
      if (row === headerRow) {
        Array.from(row.cells).forEach((cell) => {
          cell.setAttribute("role", "columnheader");
        });
        return;
      }

      const activeGroups = rowGroups
        .filter((group) => group.column === 0 && group.endRow > rowIndex)
        .map((group) => group.label);
      let columnIndex = 0;
      Array.from(row.cells).forEach((cell) => {
        while (occupiedUntil[columnIndex] > rowIndex) {
          columnIndex += 1;
        }

        const columnSpan = cell.colSpan || 1;
        const rowSpan = cell.rowSpan || 1;
        const label = labels
          .slice(columnIndex, columnIndex + columnSpan)
          .filter(Boolean)
          .join(" / ");

        if (cell.tagName === "TH") {
          cell.setAttribute(
            "role",
            cell.scope === "row" || cell.scope === "rowgroup" ? "rowheader" : "columnheader",
          );
          if (cell.scope === "rowgroup") {
            const groupLabel = cell.textContent.trim();
            if (groupLabel) activeGroups.push(groupLabel);
            if (rowSpan > 1) {
              rowGroups.push({
                column: columnIndex,
                endRow: rowIndex + rowSpan,
                label: groupLabel,
              });
            }
          } else if (label) {
            cell.dataset.label = label;
          }
        } else {
          cell.setAttribute("role", "cell");
          if (label) cell.dataset.label = label;
        }

        for (let offset = 0; offset < columnSpan; offset += 1) {
          occupiedUntil[columnIndex + offset] = rowIndex + rowSpan;
        }
        columnIndex += columnSpan;
      });
      if (activeGroups.length) {
        row.dataset.rowGroup = activeGroups.join(" / ");
      }
    });
  });
}

function updateTopicNavigation() {
  if (!prevButton || !nextButton) return;
  const index = currentTopicList.findIndex((topic) => topic.id === currentTopic);
  prevButton.disabled = index <= 0;
  nextButton.disabled = index >= currentTopicList.length - 1;
}

function navigateTopic(direction) {
  if (!currentTopicList.length) {
    return;
  }

  const currentIndex = currentTopicList.findIndex((topic) => topic.id === currentTopic);
  const nextIndex = currentIndex + direction;

  if (nextIndex >= 0 && nextIndex < currentTopicList.length) {
    currentTopic = currentTopicList[nextIndex].id;
    renderTopic();
  }
}

window.addEventListener("scroll", updateBackToTopVisibility, { passive: true });
window.addEventListener("resize", () => {
  updateBackToTopVisibility();
  if (window.innerWidth >= 900) {
    hideMobileSidebar();
  }
});
})();


