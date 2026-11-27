import { useEffect, useState } from 'react';
import { postJson } from '../utils/api';

function BookingPaymentResultPage({
  bookingId,
  encodedResponse,
  user,
  onNavigateAuth,
  onBrowseProperties,
}) {
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let isCurrentRequest = true;

    postJson(`/bookings/${bookingId}/verify`, { data: encodedResponse || '' })
      .then((verification) => {
        if (isCurrentRequest) {
          setResult(verification);
        }
      })
      .catch((requestError) => {
        if (isCurrentRequest) {
          setError(requestError.message || 'Unable to verify the payment.');
        }
      });

    const url = new URL(window.location.href);
    url.searchParams.delete('payment');
    url.searchParams.delete('bookingId');
    url.searchParams.delete('data');
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);

    return () => {
      isCurrentRequest = false;
    };
  }, [bookingId, encodedResponse]);

  const heading = result?.status === 'confirmed'
    ? 'Booking confirmed'
    : result?.status === 'payment_received_review'
      ? 'Payment received'
      : result?.status === 'failed' || result?.status === 'expired'
        ? 'Booking not completed'
        : error
          ? 'Payment verification needed'
          : 'Verifying your payment';

  return (
    <main className="grid min-h-screen place-items-center bg-gray-100 px-4 py-8">
      <section className="w-full max-w-lg rounded-3xl border border-gray-300 bg-white p-6 sm:p-8">
        <p className="mb-3 text-xs font-bold uppercase tracking-[0.15em] text-gray-600">Ghar Hub · eSewa</p>
        <h1 className="m-0 text-3xl font-bold leading-tight text-gray-900">{heading}</h1>
        <p className="mb-0 mt-4 text-sm leading-6 text-gray-600" role={error ? 'alert' : 'status'}>
          {result?.message || error || 'Checking the transaction directly with eSewa. Please wait.'}
        </p>
        {!user && error && (
          <button
            className="mt-5 rounded-xl border border-gray-300 bg-white px-4 py-3 font-semibold text-gray-900 transition hover:bg-gray-50"
            onClick={() => onNavigateAuth('login')}
            type="button"
          >
            Log in to check booking
          </button>
        )}
        <button
          className="mt-6 w-full rounded-xl border border-gray-700 bg-gray-700 px-4 py-3 font-semibold text-white transition hover:bg-gray-800"
          onClick={onBrowseProperties}
          type="button"
        >
          Browse properties
        </button>
      </section>
    </main>
  );
}

export default BookingPaymentResultPage;
