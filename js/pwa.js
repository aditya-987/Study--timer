if (
  window.isSecureContext &&
  (location.protocol === 'https:' || location.protocol === 'http:') &&
  'serviceWorker' in navigator
) {
  navigator.serviceWorker.register('./sw.js').catch((error) => {
    console.warn('Study Timer could not enable offline caching.', error);
  });
}
