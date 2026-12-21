const waitlistForm = document.getElementById('waitlistForm');
const waitlistMessage = document.getElementById('waitlistMessage');
const waitlistOffer = document.getElementById('waitlistOffer');
const navToggle = document.getElementById('navToggle');
const mainNav = document.getElementById('mainNav');
const navBackdrop = document.getElementById('navBackdrop');

function closeMobileNav() {
  navToggle.classList.remove('is-open');
  navToggle.setAttribute('aria-expanded', 'false');
  mainNav.classList.remove('is-open');
  navBackdrop.classList.remove('is-open');
}

navToggle.addEventListener('click', () => {
  const willOpen = !mainNav.classList.contains('is-open');
  navToggle.classList.toggle('is-open', willOpen);
  navToggle.setAttribute('aria-expanded', String(willOpen));
  mainNav.classList.toggle('is-open', willOpen);
  navBackdrop.classList.toggle('is-open', willOpen);
});
navBackdrop.addEventListener('click', closeMobileNav);
mainNav.querySelectorAll('.nav-link').forEach((link) => link.addEventListener('click', closeMobileNav));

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
        phone: formData.get('phone'),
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
