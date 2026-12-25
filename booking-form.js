(() => {
  const EMAILJS_SERVICE_ID = 'service_a1yxb8o';
  const EMAILJS_TEMPLATE_ID = 'template_1n2mfyq';
  const bookingForm = document.getElementById('bookingForm');
  const formSuccess = document.getElementById('formSuccess');
  const countrySelect = document.getElementById('country');
  const currencySymbol = document.getElementById('currencySymbol');

  if (!bookingForm || !formSuccess || !countrySelect || !currencySymbol) return;

  countrySelect.addEventListener('change', () => {
    currencySymbol.textContent = countrySelect.options[countrySelect.selectedIndex].dataset.symbol || '—';
  });
  document.getElementById('eventDate').min = new Date().toISOString().split('T')[0];

  bookingForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!bookingForm.checkValidity()) {
      bookingForm.reportValidity();
      return;
    }

    const button = bookingForm.querySelector('.btn-submit');
    const originalText = button.textContent;
    button.disabled = true;
    button.textContent = 'Sending…';
    formSuccess.classList.remove('show', 'error');

    const selectedCountry = countrySelect.options[countrySelect.selectedIndex];
    const templateParams = {
      form_type: 'Booking Request',
      from_name: document.getElementById('fullName').value.trim(),
      from_email: document.getElementById('email').value.trim(),
      phone: document.getElementById('phone').value.trim(),
      event_type: document.getElementById('eventType').value,
      event_date: document.getElementById('eventDate').value,
      event_time: document.getElementById('eventTime').value,
      country: selectedCountry.textContent,
      budget: `${currencySymbol.textContent} ${document.getElementById('budget').value}`,
      location: document.getElementById('location').value.trim(),
      rating: '—',
      message: document.getElementById('notes').value.trim() || 'No additional notes',
    };

    try {
      await emailjs.send(EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, templateParams);
      formSuccess.textContent = "Thank you — your booking request has been received. We'll be in touch shortly.";
      formSuccess.classList.add('show');
      bookingForm.reset();
      currencySymbol.textContent = '$';
    } catch (error) {
      console.error('EmailJS booking submission failed:', error);
      formSuccess.textContent = 'Something went wrong sending your request — please try again or contact us directly.';
      formSuccess.classList.add('show', 'error');
    } finally {
      button.disabled = false;
      button.textContent = originalText;
    }
  });
})();
