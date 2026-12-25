// Starts the page. If it can't start, the phone may be holding files of two different versions.
// Then all of them are fetched again, once. The page never just stays empty.
const query = new URLSearchParams(location.search);

async function startAfresh() {
  const files = performance.getEntriesByType('resource').map(({ name }) => name)
    .filter((name) => name.startsWith(`${location.origin}/`) && /\.(js|css)(\?|$)/.test(name));
  await Promise.allSettled(files.map((file) => fetch(file, { cache: 'reload' })));
  location.replace(`${location.pathname}?again=${Date.now()}${location.hash}`);
}

try {
  await import('./app.js?v=447ac67224');
  if (query.has('again')) history.replaceState(null, '', location.pathname + location.hash);
} catch (error) {
  console.error(error);
  if (query.has('again')) {
    document.getElementById('no-start').hidden = false;
    document.getElementById('start-again').addEventListener('click', startAfresh);
  } else startAfresh();
}
