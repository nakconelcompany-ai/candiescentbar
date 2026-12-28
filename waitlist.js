const waitlistForm = document.getElementById('waitlistForm');
const waitlistMessage = document.getElementById('waitlistMessage');
const waitlistOffer = document.getElementById('waitlistOffer');
const waitlistBackgroundVideo = document.getElementById('waitlistBackgroundVideo');
const mobileWaitlistVideo = window.matchMedia('(max-width: 768px)');
const reducedMotionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
let activeWaitlistVideoSource = '';

function updateWaitlistBackgroundVideo() {
  if (!waitlistBackgroundVideo) return;
  if (reducedMotionPreference.matches) {
    activeWaitlistVideoSource = '';
    waitlistBackgroundVideo.pause();
    waitlistBackgroundVideo.removeAttribute('src');
    waitlistBackgroundVideo.load();
    return;
  }

  const source = mobileWaitlistVideo.matches
    ? waitlistBackgroundVideo.dataset.mobileSrc
    : waitlistBackgroundVideo.dataset.desktopSrc;
  if (!source || source === activeWaitlistVideoSource) return;

  activeWaitlistVideoSource = source;
  waitlistBackgroundVideo.src = source;
  waitlistBackgroundVideo.load();
  const playPromise = waitlistBackgroundVideo.play();
  if (playPromise) {
    playPromise.catch((error) => {
      if (activeWaitlistVideoSource === source) {
        console.error('Waitlist background video autoplay failed:', error);
      }
    });
  }
}

window.addEventListener('resize', updateWaitlistBackgroundVideo, { passive: true });
reducedMotionPreference.addEventListener('change', updateWaitlistBackgroundVideo);
updateWaitlistBackgroundVideo();

async function loadWaitlistOffer() {
  try {
    const response = await fetch('/api/waitlist-settings');
    if (!response.ok) throw new Error('Unable to load waitlist offer');
    const settings = await response.json();
    if (settings.discount && settings.earlySignupCount > 0) {
      waitlistOffer.textContent = `The first ${settings.earlySignupCount} people to join will receive ${settings.discount}.`;
    }
  } catch (error) {
    console.error('Could not load waitlist offer:', error);
  }
}

waitlistForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!waitlistForm.checkValidity()) {
    waitlistForm.reportValidity();
    return;
  }

  const submitButton = waitlistForm.querySelector('.btn-submit');
  const originalButtonText = submitButton.textContent;
  const formData = new FormData(waitlistForm);
  submitButton.disabled = true;
  submitButton.textContent = 'Joining…';
  waitlistMessage.classList.remove('error', 'show');

  try {
    const response = await fetch('/api/waitlist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: formData.get('name'),
        email: formData.get('email'),
        consent: formData.get('consent') === 'on',
        website: formData.get('website'),
      }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Unable to join the waitlist');
    waitlistMessage.textContent = result.message;
    waitlistMessage.classList.add('show');
    waitlistForm.reset();
  } catch (error) {
    console.error('Waitlist signup failed:', error);
    waitlistMessage.textContent = 'We could not save your signup. Please try again.';
    waitlistMessage.classList.add('show', 'error');
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = originalButtonText;
  }
});

document.getElementById('year').textContent = new Date().getFullYear();
loadWaitlistOffer();
