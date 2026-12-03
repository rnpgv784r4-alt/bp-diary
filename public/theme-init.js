// Apply Day / Night mode before the first paint so there's no flash.
// Kept in its own file so the Content Security Policy can forbid inline scripts.
try {
        var p = JSON.parse(localStorage.getItem('bpdiary.theme') || '"system"');
        var d = p === 'dark' || (p !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
        if (d) document.documentElement.classList.add('dark');
      } catch (e) {}
