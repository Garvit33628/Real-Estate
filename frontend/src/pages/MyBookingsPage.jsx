import { useEffect, useState } from 'react';
import SiteHeader from '../components/SiteHeader';
import { deleteJson, getJson } from '../utils/api';
import { formatNpr } from '../utils/formatters';

const bookingStatusLabels = {
  pending_payment: 'Awaiting payment',
  confirmed: 'Confirmed',
  completed: 'Completed',
  cancelled: 'Cancelled',
  failed: 'Payment failed',
  expired: 'Expired',
  payment_received_review: 'Payment review',
};

function MyBookingsPage({
  user,
  onNavigateAuth,
  onBrowseProperties,
  onViewFavorites,
  onViewBookings,
  onOpenAdmin,
  onLogout,
}) {
  const [bookings, setBookings] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [cancellingId, setCancellingId] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let isCurrentRequest = true;

    getJson('/bookings/mine')
      .then((results) => {
        if (isCurrentRequest) {
          setBookings(Array.isArray(results) ? results : []);
        }
      })
      .catch((requestError) => {
        if (isCurrentRequest) {
          setError(requestError.message || 'Unable to load your bookings.');
        }
      })
      .finally(() => {
        if (isCurrentRequest) {
          setIsLoading(false);
        }
      });

    return () => {
      isCurrentRequest = false;
    };
  }, []);

  const handleCancel = async (bookingId) => {
    if (!window.confirm('Cancel this reservation?')) {
      return;
    }

    setCancellingId(bookingId);
    setError('');
    setMessage('');

    try {
      const response = await deleteJson(`/bookings/${bookingId}`);
      setBookings((current) => current.map((booking) => (
        booking._id === bookingId
          ? { ...booking, ...response.data }
          : booking
      )));
      setMessage(response.data.message || 'Reservation cancelled.');
    } catch (requestError) {
      setError(requestError.message || 'Unable to cancel this reservation.');
    } finally {
      setCancellingId('');
    }
  };

  return (
    <div className="min-h-screen bg-gray-100 text-gray-900">
      <SiteHeader
        user={user}
        onNavigateAuth={onNavigateAuth}
        onBrowseProperties={onBrowseProperties}
        onViewFavorites={onViewFavorites}
        onViewBookings={onViewBookings}
        onOpenAdmin={onOpenAdmin}
        onLogout={onLogout}
      />

      <main className="mx-auto w-full max-w-6xl px-4 pb-14 pt-10 sm:px-6 lg:px-8">
        <div className="mb-7">
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.15em] text-gray-600">Your account</p>
          <h1 className="m-0 text-3xl font-bold leading-tight text-gray-900 sm:text-4xl">My bookings</h1>
          <p className="mb-0 mt-3 max-w-2xl text-sm leading-6 text-gray-600">
            Review your reservations and cancel an unpaid reservation before its payment is confirmed.
          </p>
        </div>

        {error && <p className="mb-5 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</p>}
        {message && <p className="mb-5 rounded-xl border border-green-300 bg-green-50 px-4 py-3 text-sm text-green-900" role="status">{message}</p>}
        {isLoading && <p className="text-sm text-gray-600" role="status">Loading your bookings...</p>}

        {!isLoading && !error && bookings.length === 0 && (
          <section className="rounded-2xl border border-gray-300 bg-white p-6">
            <h2 className="mb-2 text-lg font-semibold">No bookings yet</h2>
            <p className="mb-5 text-sm text-gray-600">Your property reservations will appear here.</p>
            <button
              className="rounded-xl border border-gray-700 bg-gray-700 px-4 py-3 font-semibold text-white transition hover:bg-gray-800"
              onClick={onBrowseProperties}
              type="button"
            >
              Browse properties
            </button>
          </section>
        )}

        <div className="grid gap-5">
          {bookings.map((booking) => {
            const property = booking.property || {};
            const location = [
              property.location?.address,
              property.location?.city,
              property.location?.state,
            ].filter(Boolean).join(', ');
            const canCancel = booking.status === 'pending_payment' && booking.paymentStatus === 'pending';
            const isPaid = ['confirmed', 'completed', 'payment_received_review'].includes(booking.status);

            return (
              <article className="rounded-2xl border border-gray-300 bg-white p-5 sm:p-6" key={booking._id}>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h2 className="m-0 text-lg font-semibold text-gray-900">{property.title || 'Property listing'}</h2>
                    <p className="mb-0 mt-1 text-sm text-gray-600">{location || 'Location unavailable'}</p>
                  </div>
                  <span className="rounded-full border border-gray-300 bg-gray-50 px-3 py-1 text-sm font-semibold text-gray-700">
                    {bookingStatusLabels[booking.status] || booking.status}
                  </span>
                </div>

                <dl className="mb-0 mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3">
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-gray-500">Deposit</dt>
                    <dd className="mb-0 mt-1 font-semibold text-gray-900">{formatNpr(booking.amount)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-gray-500">Created</dt>
                    <dd className="mb-0 mt-1 text-sm text-gray-700">{new Date(booking.createdAt).toLocaleDateString()}</dd>
                  </div>
                  {booking.referenceId && (
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wide text-gray-500">eSewa reference</dt>
                      <dd className="mb-0 mt-1 break-all text-sm text-gray-700">{booking.referenceId}</dd>
                    </div>
                  )}
                </dl>

                {canCancel && (
                  <div className="mt-5 border-t border-gray-200 pt-4">
                    <p className="mb-3 text-sm leading-6 text-gray-600">
                      This reservation is still unpaid. Cancelling it releases the property and does not initiate a payment or refund.
                    </p>
                    <button
                      className="rounded-xl border border-red-300 bg-white px-4 py-2.5 text-sm font-semibold text-red-800 transition hover:bg-red-50 disabled:cursor-wait disabled:opacity-60"
                      disabled={cancellingId === booking._id}
                      onClick={() => handleCancel(booking._id)}
                      type="button"
                    >
                      {cancellingId === booking._id ? 'Cancelling...' : 'Cancel reservation'}
                    </button>
                  </div>
                )}
                {isPaid && (
                  <p className="mb-0 mt-5 border-t border-gray-200 pt-4 text-sm leading-6 text-gray-600">
                    Paid bookings can’t be cancelled online. Contact the listing team for cancellation and refund assistance.
                  </p>
                )}
              </article>
            );
          })}
        </div>
      </main>
    </div>
  );
}

export default MyBookingsPage;
