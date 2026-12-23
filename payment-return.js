const title = document.getElementById('paymentTitle');
const message = document.getElementById('paymentMessage');
const link = document.getElementById('paymentLink');
const reference = new URLSearchParams(window.location.search).get('reference');

async function verifyPayment() {
  if (!reference) {
    title.textContent = 'No payment reference found';
    message.textContent = 'Please contact us if you completed payment and need help with your order.';
    return;
  }

  try {
    const response = await fetch(`/api/paystack-verify?reference=${encodeURIComponent(reference)}`);
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Unable to verify payment.');
    if (result.paid) {
      title.textContent = 'Thank you for your order';
      message.textContent = result.stockAvailable === false
        ? `Your payment is confirmed, but an item sold out while your payment was processing. Contact us with order reference ${result.reference} so we can help.`
        : `Your payment is confirmed. Your order reference is ${result.reference}.`;
      localStorage.removeItem('candieScentBarCart');
      window.updateCartBadge();
      window.dispatchEvent(new Event('candie-cart-updated'));
    } else {
      title.textContent = 'Payment not confirmed';
      message.textContent = 'We could not confirm this payment. If you were charged, please contact us with your payment reference.';
    }
  } catch (error) {
    console.error('Payment verification failed:', error);
    title.textContent = 'We could not verify your payment';
    message.textContent = 'Please try again in a moment. If you were charged, contact us with your Paystack reference.';
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'btn btn-outline-gold';
    retry.textContent = 'Check payment again';
    retry.addEventListener('click', () => window.location.reload());
    link.before(retry);
  }
}

verifyPayment();
