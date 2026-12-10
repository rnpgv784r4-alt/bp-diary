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
      } catch (e) {}
