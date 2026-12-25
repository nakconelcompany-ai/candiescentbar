emailjs.init({ publicKey: '9gQFOYHV7XR0m9AuY' });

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

document.getElementById('year').textContent = new Date().getFullYear();
