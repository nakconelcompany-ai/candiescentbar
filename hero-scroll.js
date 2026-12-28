(() => {
  const section = document.querySelector('.hero-scroll');
  const video = document.getElementById('heroScrollVideo');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  if (!section || !video || !video.dataset.src || reducedMotion.matches || navigator.connection?.saveData) return;

  section.classList.add('is-scroll-scrubbing');
  video.preload = 'auto';
  let frameRequest = 0;

  function scrubToScroll() {
    frameRequest = 0;
    if (!Number.isFinite(video.duration) || video.duration <= 0 || video.readyState < HTMLMediaElement.HAVE_METADATA || video.seeking) return;

    const scrollRange = section.offsetHeight - window.innerHeight;
    if (scrollRange <= 0) return;

    const progress = Math.max(0, Math.min(1, (window.scrollY - section.offsetTop) / scrollRange));
    const targetTime = Math.min(video.duration - 0.04, progress * video.duration);
    if (Math.abs(video.currentTime - targetTime) < 0.04) return;

    video.currentTime = targetTime;
  }

  function requestScrub() {
    if (!frameRequest) frameRequest = window.requestAnimationFrame(scrubToScroll);
  }

  window.addEventListener('scroll', requestScrub, { passive: true });
  window.addEventListener('resize', requestScrub, { passive: true });
  video.addEventListener('loadedmetadata', requestScrub);
  video.addEventListener('seeked', requestScrub);
  video.src = video.dataset.src;
  video.load();
  requestScrub();
})();
