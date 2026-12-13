// Apply Day / Night mode before the first paint so there's no flash.
// Kept in its own file so the Content Security Policy can forbid inline scripts.
try {
        var p = JSON.parse(localStorage.getItem('bpdiary.theme') || '"system"');
        // Automatic follows the sky: dark from about 40 minutes after sunset until sunrise (same math as src/lib/scene.js).
        var now = new Date(), n = Math.floor((now - new Date(now.getFullYear(), 0, 0)) / 864e5);
        var lat = 38.6 * Math.PI / 180, decl = 23.44 * Math.PI / 180 * Math.sin(2 * Math.PI * (284 + n) / 365);
        var cosH = (Math.cos(90.833 * Math.PI / 180) - Math.sin(lat) * Math.sin(decl)) / (Math.cos(lat) * Math.cos(decl));
        var half = Math.acos(Math.max(-1, Math.min(1, cosH))) * 180 / Math.PI / 15 * 60;
        var jan = new Date(now.getFullYear(), 0, 1).getTimezoneOffset(), jul = new Date(now.getFullYear(), 6, 1).getTimezoneOffset();
        var noon = 720 + (now.getTimezoneOffset() < Math.max(jan, jul) ? 60 : 0), m = now.getHours() * 60 + now.getMinutes();
        var sky = m >= noon + half + 40 || m < noon - half - 45;
        var d = p === 'dark' || (p !== 'light' && sky);
        if (d) document.documentElement.classList.add('dark');
        // The iPhone paints the band behind the time and battery once, as the app opens (iOS 26.1), so give the page its
        // real top color now, before the first paint (same colors as LOOK_TOP in src/lib/theme.js; Sky paintings: the last one used)
        var look = JSON.parse(localStorage.getItem('bpdiary.look') || '"nature"');
        var TOP = { rose: ['#fbf5f0', '#241c35'], slate: ['#f5f6f8', '#0b1631'], fishing: ['#fdfdfd', '#849cb2'] };
        var top = TOP[look] ? TOP[look][d ? 1 : 0] : (localStorage.getItem('bpdiary.topColor') || (d ? '#131e28' : '#f7f3eb'));
        if (TOP[look]) document.documentElement.setAttribute('data-look', look);
        document.documentElement.style.backgroundColor = top;
        var meta = document.querySelector('meta[name="theme-color"]'); if (meta) meta.setAttribute('content', top);
      } catch (e) {}

// Safety net: if the app hasn't drawn anything after a few seconds, show what went wrong instead of a white page.
(function () {
  var errs = [];
  window.addEventListener('error', function (e) {
    errs.push((e.message || (e.target && (e.target.src || e.target.href)) || 'load error') + (e.filename ? ' @ ' + e.filename.split('/').pop() + ':' + e.lineno : ''));
  }, true);
  window.addEventListener('unhandledrejection', function (e) { errs.push('promise: ' + (e.reason && (e.reason.message || e.reason))); });
  setTimeout(function () {
    var root = document.getElementById('root');
    if (!root || root.childElementCount) return;
    var ua = navigator.userAgent.replace(/</g, '');
    var esc = function (t) { return String(t).replace(/[&<]/g, function (c) { return c === '&' ? '&amp;' : '&lt;'; }); };
    root.innerHTML = '<div style="padding:2rem 1.25rem;font:20px/1.45 system-ui,sans-serif;color:#2a2a2a;background:#f7f3eb;min-height:100vh">' +
      '<h1 style="font-size:28px;margin:0 0 .5rem">BP Diary didn\u2019t start</h1>' +
      '<p style="margin:0 0 1rem">Your readings are safe on this phone. Please close the app completely and open it again.</p>' +
      '<p style="margin:1.5rem 0 .25rem;font-size:16px">For Lee (take a screenshot):</p>' +
      '<pre style="white-space:pre-wrap;font-size:13px;background:#fff;padding:12px;border-radius:12px">' + esc(errs.join('\n') || 'No error message') + '\n\n' + esc(ua) + '</pre></div>';
  }, 6000);
})();
