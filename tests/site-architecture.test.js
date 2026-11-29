const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { after, before, test } = require("node:test");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const dist = path.join(root, "dist");
let server;
let baseUrl;

before(async () => {
  server = http.createServer((request, response) => {
    const url = new URL(request.url, "http://localhost");
    let pathname = decodeURIComponent(url.pathname);
    if (pathname.endsWith("/")) {
      pathname += "index.html";
    }

    let filePath = path.resolve(dist, "." + pathname);
    if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
      filePath = path.join(filePath, "index.html");
    }

    const relativePath = path.relative(dist, filePath);
    if (relativePath.startsWith("..") || path.isAbsolute(relativePath)) {
      response.writeHead(403);
      response.end("Forbidden");
      return;
    }
    fs.readFile(filePath, (error, content) => {
      if (error) {
        response.writeHead(404);
        response.end("Not found: " + pathname);
        return;
      }
      const ext = path.extname(filePath);
      const types = {
        ".html": "text/html",
        ".css": "text/css",
        ".js": "application/javascript",
        ".json": "application/json",
        ".pdf": "application/pdf",
      };
      response.writeHead(200, { "Content-Type": types[ext] || "application/octet-stream" });
      response.end(content);
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
});

function loadDataModules(files) {
  const context = vm.createContext({});
  for (const file of files) {
    const source = fs.readFileSync(path.join(root, file), "utf8");
    vm.runInContext(source, context, { filename: file });
  }
  return context;
}

test("course data contains notes only; quizzes and books are separate modules", () => {
  const context = loadDataModules([
    "src/scripts/data/site-data.js",
    "src/scripts/data/quizzes.js",
  ]);

  assert.equal(Object.keys(context.CATEGORIES).length, 11);
  for (const category of Object.values(context.CATEGORIES)) {
    assert.deepEqual(Object.keys(category), ["notes"]);
    assert.ok(Array.isArray(category.notes));
  }
  assert.equal(Object.keys(context.QUIZZES).length, 11);

  const booksData = JSON.parse(
    fs.readFileSync(path.join(root, "src/data/books.json"), "utf8"),
  );
  assert.ok(Array.isArray(booksData.books));
  assert.ok(booksData.books.length > 0);

  const siteDataSource = fs.readFileSync(
    path.join(root, "src/scripts/data/site-data.js"),
    "utf8",
  );
  assert.doesNotMatch(siteDataSource, /\bflashcards\b|\bconcepts\s*:/i);
});

test("every quiz question has four valid choices and a valid answer index", () => {
  const { QUIZZES } = loadDataModules(["src/scripts/data/quizzes.js"]);
  const expectedCounts = {
    "o-level": 10,
    "a-level": 10,
    university: 10,
    "9th-sindh-board": 139,
    "10th-sindh-board": 149,
    "11th-sindh-board": 10,
    "12th-sindh-board": 10,
    "9th-federal-board": 162,
    "10th-federal-board": 170,
    "11th-federal-board": 10,
    "12th-federal-board": 10,
  };
  assert.deepEqual(
    Object.fromEntries(
      Object.entries(QUIZZES).map(([level, questions]) => [
        level,
        questions.length,
      ]),
    ),
    expectedCounts,
  );

  for (const [level, questions] of Object.entries(QUIZZES)) {
    assert.ok(questions.length > 0, `${level} should have questions`);
    for (const [index, question] of questions.entries()) {
      assert.equal(typeof question.q, "string", `${level} question ${index + 1}`);
      assert.equal(question.opts.length, 4, `${level} question ${index + 1}`);
      assert.ok(
        Number.isInteger(question.ans) &&
          question.ans >= 0 &&
          question.ans < question.opts.length,
        `${level} question ${index + 1} has an invalid answer index`,
      );
    }
  }
});

test("Federal 9th step-count answer keys remain C: 4 and B: 6", () => {
  const { QUIZZES } = loadDataModules(["src/scripts/data/quizzes.js"]);
  const questions = QUIZZES["9th-federal-board"];
  const simple = questions.find(
    (question) => question.q === "How many steps are there for simple problems?",
  );
  const complex = questions.find(
    (question) => question.q === "How many steps are there for complex problems?",
  );

  assert.ok(simple);
  assert.ok(complex);
  assert.equal(simple.ans, 2);
  assert.equal(simple.opts[simple.ans], "4");
  assert.equal(complex.ans, 1);
  assert.equal(complex.opts[complex.ans], "6");
});

test("books only expose download links and contain no sourceUrl property", () => {
  const booksData = JSON.parse(
    fs.readFileSync(path.join(root, "src/data/books.json"), "utf8"),
  );
  const BOOKS = booksData.books;
  const categories = booksData.categories;

  assert.ok(BOOKS.length > 0);
  assert.ok(BOOKS.some((book) => book.title === "Data Science from Scratch"));
  assert.ok(Array.isArray(categories) && categories.includes("All"));
  assert.equal(new Set(BOOKS.map((book) => book.title)).size, BOOKS.length);

  for (const book of BOOKS) {
    assert.equal(typeof book.title, "string");
    assert.equal(typeof book.author, "string");
    assert.ok(Array.isArray(book.categories) && book.categories.length > 0);
    assert.match(book.actionUrl, /^https:\/\//);
    assert.equal(Object.hasOwn(book, "sourceUrl"), false);
    for (const category of book.categories) {
      assert.ok(categories.includes(category), `unknown category: ${category}`);
    }
  }
});

test("classroom configuration has 10 defined classroom notes", () => {
  const classroomData = loadDataModules(["src/scripts/data/classrooms.js"]);
  assert.equal(Object.keys(classroomData.CLASSROOM_NOTES).length, 10);
});

test("classroom and quiz breadcrumbs link Home to the site root", () => {
  const context = loadDataModules([
    "src/scripts/data/site-data.js",
    "src/scripts/views/classroom.js",
    "src/scripts/views/quiz.js",
  ]);
  context.CSHtml = { escape: (value) => String(value) };

  const quizBreadcrumb = context.ClassroomView.breadcrumb("university", "Quiz");
  const classroomPage = context.ClassroomView.render("9th-sindh-board");
  const quizPage = context.QuizView.render(
    "9th Grade",
    quizBreadcrumb,
    12,
    "Foundational Computer Science",
  );

  assert.match(quizBreadcrumb, /<a href="\/">Home<\/a>/);
  assert.match(classroomPage, /<a href="\/">Home<\/a>/);
  assert.doesNotMatch(quizBreadcrumb, /<a href="\/portal">Home<\/a>/);
  assert.doesNotMatch(classroomPage, /<a href="\/portal">Home<\/a>/);
  assert.match(classroomPage, /class="section-wrap classroom-page"/);
  assert.match(classroomPage, /href="\/notes\?level=9th-sindh-board"/);
  assert.match(classroomPage, /href="\/quiz\?level=9th-sindh-board"/);
  assert.match(quizPage, /class="quiz-intro-panel"/);
  assert.match(quizPage, /<strong>12<\/strong>/);
  assert.match(quizPage, /Foundational Computer Science/);
  for (const id of [
    "quiz-report-student",
    "quiz-report-status",
    "quiz-result-score",
    "quiz-report-attempted",
    "quiz-report-start-time",
    "quiz-report-download",
    "quiz-restart-end",
  ]) {
    assert.match(quizPage, new RegExp(`id="${id}"`));
  }

  for (const [level, meta] of Object.entries(context.CATEGORY_META)) {
    const levelClassroom = context.ClassroomView.render(level);
    const levelQuiz = context.QuizView.render(
      meta.label,
      context.ClassroomView.breadcrumb(level, "Quiz"),
      1,
      meta.subtitle,
    );

    assert.match(levelClassroom, /class="classroom-hero /, level);
    assert.match(
      levelClassroom,
      new RegExp(`href="/notes\\?level=${level}"`),
      level,
    );
    assert.match(levelQuiz, /class="quiz-intro-panel"/, level);
    assert.match(levelQuiz, new RegExp(`<h1>${meta.label} Practice Quiz</h1>`), level);
  }
});

test("PDF-backed classroom units expose their subtopics as note entries", () => {
  const jsonRoot = path.join(root, "public", "assets", "json");
  let convertedUnits = 0;

  for (const board of ["sindh-board", "federal-board"]) {
    const boardPath = path.join(jsonRoot, board);
    for (const file of fs.readdirSync(boardPath).filter((name) => name.endsWith(".json"))) {
      const notes = JSON.parse(fs.readFileSync(path.join(boardPath, file), "utf8"));
      for (const [unit, unitData] of Object.entries(notes)) {
        if (!/^Unit \d+$/.test(unit) || !unitData.pdf || !Array.isArray(unitData.topics)) {
          continue;
        }

        assert.ok(unitData.topics.length > 0, `${file} ${unit} should have subtopics`);
        convertedUnits += 1;
        for (const topic of unitData.topics) {
          const key = typeof topic === "string" ? topic : (topic.key || topic.title);
          const entry = typeof topic === "string"
            ? notes[key]
            : (notes[topic.key] || notes[topic.title] || topic);
          assert.ok(entry, `${file} ${unit} references missing topic ${key}`);
          assert.equal(typeof entry.title, "string", `${file} ${key} needs a title`);
          assert.equal(typeof entry.content, "string", `${file} ${key} needs HTML note content`);
          assert.match(entry.content, /<[a-z][^>]*>/i, `${file} ${key} should use HTML tags`);
          assert.equal(Object.hasOwn(entry, "pdfContent"), false);
          assert.equal(entry.pdf || unitData.pdf, unitData.pdf, `${file} ${key} should retain its PDF`);
        }
      }
    }
  }

  assert.ok(convertedUnits > 0);

  const sindhNinth = JSON.parse(
    fs.readFileSync(path.join(jsonRoot, "sindh-board", "9th_grade.json"), "utf8"),
  );
  const nestedEvolution = sindhNinth["Unit 1"].topics.find(
    (topic) => topic.title === "Evolution of Computers",
  );
  const nestedClassification = sindhNinth["Unit 1"].topics.find(
    (topic) => topic.title === "Classification of Computers",
  );
  assert.match(nestedEvolution.content, /Computers evolved across three main eras/);
  assert.equal(Object.hasOwn(nestedEvolution, "pdfContent"), false);
  assert.match(nestedClassification.content, /Computers are classified in different ways/);
  assert.match(nestedClassification.content, /General-purpose computers are designed/);
  assert.equal(Object.hasOwn(nestedClassification, "pdfContent"), false);
});

test("Astro learning features have direct static pages with route-specific data in dist", () => {
  const pageRoutes = {
    "index.html": "home",
    "portal/index.html": "home",
    "instructor/index.html": "resume",
    "classroom/index.html": "cat-hub",
    "notes/index.html": "notes",
    "quiz/index.html": "cat-quiz",
    "tutorials/index.html": "tutorial",
    "blog/index.html": "blog",
    "blog-post/index.html": "blog-post",
    "glossary/index.html": "glossary",
    "books/index.html": "books",
  };

  for (const [file, route] of Object.entries(pageRoutes)) {
    const html = fs.readFileSync(path.join(dist, file), "utf8");
    assert.match(html, new RegExp(`<body[^>]*data-page="${route}"`), file);
    assert.match(html, /<main id="main-content">/, file);
  }

  const quizPage = fs.readFileSync(path.join(dist, "quiz/index.html"), "utf8");

  const notesPage = fs.readFileSync(path.join(dist, "notes/index.html"), "utf8");
  assert.match(notesPage, /\/assets\/css\/notes\.css/);

  const homePage = fs.readFileSync(path.join(dist, "index.html"), "utf8");
  assert.match(homePage, /href="\/classroom\?level=9th-federal-board"/);
  assert.match(homePage, /id="portal-hero-title"/);
  assert.match(homePage, /Choose your curriculum/);
  assert.match(homePage, /href="\/classroom\?level=9th-sindh-board"/);
  assert.match(homePage, /href="\/classroom\?level=o-level"/);
  assert.match(homePage, /href="\/quiz\?level=university"/);
  assert.match(homePage, /id="skills"/);
  assert.match(homePage, /src="\/assets\/images\/cs\.gif"/);
  assert.match(homePage, /alt="Animated illustration of a student studying at a computer desk"/);
  assert.match(homePage, /width="800" height="600"/);

  const instructorPage = fs.readFileSync(path.join(dist, "instructor/index.html"), "utf8");
  assert.match(instructorPage, /Awinash Goswami/);
  assert.match(instructorPage, /href="\/"/);

  const bookPage = fs.readFileSync(path.join(dist, "books/index.html"), "utf8");
  assert.match(bookPage, /Computer Science Books/);
  assert.match(bookPage, /Think C\+\+/);

  const blogPage = fs.readFileSync(path.join(dist, "blog/index.html"), "utf8");
  assert.match(blogPage, /How to Ace Your Computer Science Exam/);

  const glossaryPage = fs.readFileSync(path.join(dist, "glossary/index.html"), "utf8");
  assert.match(glossaryPage, /CS Glossary/);
  assert.match(glossaryPage, /Binary Number System/);

  const tutorialsPage = fs.readFileSync(path.join(dist, "tutorials/index.html"), "utf8");
  assert.match(tutorialsPage, /Video Tutorials/);
  assert.match(tutorialsPage, /O Level CS Course/);
});

test("Astro static site shell renders brand and navigation items", () => {
  const homeHtml = fs.readFileSync(path.join(dist, "index.html"), "utf8");
  const navItems = [...homeHtml.matchAll(/data-navpage="(home|books|blog|glossary)"/g)]
    .map((match) => match[1]);
  assert.deepEqual(navItems, ["home", "books", "blog", "glossary"]);
  assert.doesNotMatch(homeHtml, /ADMIN_PASS|showBlogAdmin|publishToGitHub|btn-admin/);
  assert.equal(fs.existsSync(path.join(dist, "admin.html")), false);
});

test("all static pages and local assets in dist are served successfully over HTTP", async () => {
  const pages = [
    "portal/",
    "",
    "instructor/",
    "home/",
    "classroom/?level=9th-federal-board",
    "notes/?level=9th-federal-board",
    "quiz/?level=9th-federal-board",
    "tutorials/",
    "blog/",
    "blog-post/?id=1",
    "glossary/",
    "books/",
    "resume/",
    "cv/",
  ];

  for (const page of pages) {
    const response = await fetch(`${baseUrl}/${page}`);
    assert.equal(response.status, 200, page);
    const html = await response.text();
    const assets = [
      ...html.matchAll(/<script[^>]*src="([^"]+)"/g),
      ...html.matchAll(/<link[^>]*href="([^"]+)"/g),
    ]
      .map((match) => match[1])
      .filter((source) => !/^https?:\/\//i.test(source));

    for (const asset of assets) {
      const assetResponse = await fetch(new URL(asset, `${baseUrl}/${page}`));
      assert.equal(assetResponse.status, 200, `${page} -> ${asset}`);
    }
  }
});
