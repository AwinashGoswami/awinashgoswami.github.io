import '../shared/html.js';
import '../data/site-data.js';
import '../views/classroom.js';

(function () {
  const queryParams = new URLSearchParams(window.location.search);
  const currentLevel = queryParams.get('level');
  const target = document.getElementById('classroom-content');

  if (
    !currentLevel ||
    !window.CATEGORY_META ||
    !Object.prototype.hasOwnProperty.call(window.CATEGORY_META, currentLevel)
  ) {
    window.CSHtml.renderRouteNotice(
      target,
      'Choose a classroom from the home page to continue.',
      'warning',
      { href: '/', label: 'Go to Home' },
    );
  } else {
    target.innerHTML = window.ClassroomView.render(currentLevel);
  }
})();
