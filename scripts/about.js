// About page: switches between the per-QR-type explanations via a standard
// tab pattern (roving tabindex, arrow-key navigation).
// Scoped to about.html &ndash; the tab markup doesn't exist elsewhere.
(function () {
  'use strict';

  var tabs = Array.prototype.slice.call(document.querySelectorAll('.tab-button'));
  if (!tabs.length) return;

  tabs.forEach(function (tab) {
    tab.addEventListener('click', function () {
      selectTab(tab);
    });

    tab.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      var currentIndex = tabs.indexOf(tab);
      var nextIndex = e.key === 'ArrowRight'
        ? (currentIndex + 1) % tabs.length
        : (currentIndex - 1 + tabs.length) % tabs.length;
      selectTab(tabs[nextIndex]);
      tabs[nextIndex].focus();
    });
  });

  function selectTab(selectedTab) {
    tabs.forEach(function (tab) {
      var isSelected = tab === selectedTab;
      tab.setAttribute('aria-selected', String(isSelected));
      tab.tabIndex = isSelected ? 0 : -1;
      document.getElementById(tab.getAttribute('aria-controls')).hidden = !isSelected;
    });

    // Keep the address bar in step (about.html#wifi etc.) so a tab can be
    // linked to directly, without adding a history entry per click.
    var key = selectedTab.id.replace(/Tab$/, '');
    if (window.history && history.replaceState) {
      history.replaceState(null, '', '#' + key);
    }
  }

  // Opens the tab named in the URL hash, e.g. about.html#wifi -> #wifiTab.
  // The home page's "QR code types" list links here this way.
  function selectTabFromHash() {
    var key = window.location.hash.replace(/^#/, '');
    var tab = key && document.getElementById(key + 'Tab');
    if (tab && tabs.indexOf(tab) !== -1) selectTab(tab);
  }

  selectTabFromHash();
  window.addEventListener('hashchange', selectTabFromHash);
})();
