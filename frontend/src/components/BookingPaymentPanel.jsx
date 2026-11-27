import { useEffect, useRef, useState } from 'react';
import { getJson, postJson } from '../utils/api';
import { formatNpr } from '../utils/formatters';

function BookingPaymentPanel({ propertyId, propertyStatus, user, onNavigateAuth }) {
  const [amount, setAmount] = useState(null);
  const [environment, setEnvironment] = useState('');
  const [isLoadingConfig, setIsLoadingConfig] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [checkout, setCheckout] = useState(null);
  const [error, setError] = useState('');
  const formRef = useRef(null);
  const isAvailable = ['for_sale', 'for_rent'].includes(propertyStatus);

  useEffect(() => {
    let isCurrentRequest = true;

    getJson('/bookings/config')
      .then((config) => {
        if (isCurrentRequest) {
          setAmount(config.amount);
          setEnvironment(config.environment);
        }
      })
      .catch((requestError) => {
        if (isCurrentRequest) {
          setError(requestError.message || 'Unable to load booking payment details.');
        }
      })
      .finally(() => {
        if (isCurrentRequest) {
          setIsLoadingConfig(false);
        }
      });

    return () => {
      isCurrentRequest = false;
    };
  }, []);

  useEffect(() => {
    if (checkout) {
      formRef.current?.submit();
    }
  }, [checkout]);

  const handleBooking = async () => {
    if (!user) {
      onNavigateAuth('login');
      return;
    }

    setError('');
    setIsSubmitting(true);

    try {
      const payment = await postJson('/bookings', { propertyId });
      setCheckout(payment);
    } catch (requestError) {
      setError(requestError.message || 'Unable to start the booking payment.');
      setIsSubmitting(false);
    }
  };

  return (
    <section className="rounded-2xl border border-gray-300 bg-white p-5" aria-labelledby="booking-heading">
      <h2 className="mb-2 text-lg font-semibold text-gray-900" id="booking-heading">Visit Property</h2>
      {isAvailable ? (
        <>
          {isLoadingConfig ? (
            <p className="mb-4 text-sm text-gray-600" role="status">Loading booking amount...</p>
          ) : amount != null ? (
            <p className="mb-4 text-sm leading-6 text-gray-600">
              Reserve this property 
            </p>
          ) : null}
         
          {error && <p className="mb-4 rounded-xl border border-red-300 bg-red-50 px-3 py-2.5 text-sm text-red-800" role="alert">{error}</p>}
          <button
            className="w-full rounded-xl border border-gray-700 bg-gray-700 px-4 py-3 font-semibold text-white transition hover:bg-gray-800 disabled:cursor-wait disabled:opacity-60"
            disabled={isLoadingConfig || amount == null || isSubmitting}
            onClick={handleBooking}
            type="button"
          >
            {isSubmitting ? 'Preparing eSewa checkout...' : user ? 'Book with eSewa' : 'Log in to book'}
          </button>
          {checkout && (
            <form ref={formRef} action={checkout.paymentUrl} method="POST" className="hidden">
              {Object.entries(checkout.formData).map(([name, value]) => (
                <input key={name} type="hidden" name={name} value={value} />
              ))}
            </form>
          )}
        </>
      ) : (
        <p className="m-0 text-sm leading-6 text-gray-600">This property is not currently available for booking.</p>
      )}
    </section>
  );
}

export default BookingPaymentPanel;
