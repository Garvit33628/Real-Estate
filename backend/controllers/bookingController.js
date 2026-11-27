import crypto from 'node:crypto';
import mongoose from 'mongoose';
import axios from 'axios';
import Booking from '../models/Booking.js';
import Property from '../models/Property.js';

const UAT_SECRET_KEY = '8gBm/:&EnhH.1/q';
const PAYMENT_WINDOW_MS = 15 * 60 * 1000;
const SIGNED_RESPONSE_FIELDS = new Set([
  'transaction_code',
  'status',
  'total_amount',
  'transaction_uuid',
  'product_code',
  'signed_field_names',
]);

const getBookingAmount = () => {
  const amount = Number(process.env.ESEWA_BOOKING_AMOUNT || 5000);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('ESEWA_BOOKING_AMOUNT must be a positive number');
  }
  return amount;
};

const getEsewaConfig = () => {
  const environment = (process.env.ESEWA_ENV || 'sandbox').trim().toLowerCase();
  if (!['sandbox', 'production'].includes(environment)) {
    throw new Error('ESEWA_ENV must be sandbox or production');
  }

  const isProduction = environment === 'production';
  const productCode = process.env.ESEWA_PRODUCT_CODE
    || (isProduction ? '' : 'EPAYTEST');
  const secretKey = process.env.ESEWA_SECRET_KEY
    || (isProduction ? '' : UAT_SECRET_KEY);

  if (!productCode || !secretKey) {
    throw new Error('ESEWA_PRODUCT_CODE and ESEWA_SECRET_KEY are required for production');
  }

  return {
    productCode,
    secretKey,
    environment,
    paymentUrl: isProduction
      ? 'https://epay.esewa.com.np/api/epay/main/v2/form'
      : 'https://rc-epay.esewa.com.np/api/epay/main/v2/form',
    statusUrl: isProduction
      ? 'https://esewa.com.np/api/epay/transaction/status/'
      : 'https://rc.esewa.com.np/api/epay/transaction/status/',
  };
};

const createSignature = (message, secretKey) => crypto
  .createHmac('sha256', secretKey)
  .update(message)
  .digest('base64');

const parseEsewaAmount = (value) => Number(String(value).replace(/,/g, ''));

const decodeAndVerifyResponse = (encodedResponse, secretKey) => {
  if (
    typeof encodedResponse !== 'string'
    || encodedResponse.length > 10000
    || !/^[A-Za-z0-9+/]+={0,2}$/.test(encodedResponse)
  ) {
    throw new Error('Invalid eSewa response');
  }

  const response = JSON.parse(Buffer.from(encodedResponse, 'base64').toString('utf8'));
  const signedFieldNames = response.signed_field_names;
  if (typeof signedFieldNames !== 'string') {
    throw new Error('Missing eSewa signed fields');
  }

  const fields = signedFieldNames.split(',');
  if (
    fields.length === 0
    || new Set(fields).size !== fields.length
    || fields.some((field) => !SIGNED_RESPONSE_FIELDS.has(field) || response[field] == null)
    || !['status', 'total_amount', 'transaction_uuid', 'product_code'].every((field) => fields.includes(field))
  ) {
    throw new Error('Invalid eSewa signed fields');
  }

  const signedMessage = fields.map((field) => `${field}=${response[field]}`).join(',');
  const expected = Buffer.from(createSignature(signedMessage, secretKey), 'base64');
  const actual = Buffer.from(String(response.signature || ''), 'base64');
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
    throw new Error('Invalid eSewa signature');
  }

  return response;
};

const releaseProperty = async (booking) => {
  await Property.updateOne(
    { _id: booking.property, activeBooking: booking._id },
    {
      $set: { status: booking.propertyStatusBeforeBooking },
      $unset: { activeBooking: 1, activeBookingExpiresAt: 1 },
    }
  );
};

const expirePendingBooking = async (propertyId) => {
  const now = new Date();
  const expiredBookings = await Booking.find({
    property: propertyId,
    status: 'pending_payment',
    expiresAt: { $lte: now },
  });

  for (const booking of expiredBookings) {
    booking.status = 'expired';
    await booking.save();
    await releaseProperty(booking);
  }
};

const bookingResult = (booking, message) => ({
  status: booking.status,
  paymentStatus: booking.paymentStatus,
  amount: booking.amount,
  currency: booking.currency,
  referenceId: booking.referenceId,
  message,
});

export const getBookingConfig = (req, res, next) => {
  try {
    const esewa = getEsewaConfig();
    res.status(200).json({
      success: true,
      data: {
        amount: getBookingAmount(),
        currency: 'NPR',
        environment: esewa.environment,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const createBookingPayment = async (req, res, next) => {
  try {
    const { propertyId } = req.body;
    if (!mongoose.isValidObjectId(propertyId)) {
      return res.status(400).json({ message: 'A valid property is required' });
    }

    const esewa = getEsewaConfig();
    const amount = getBookingAmount();
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';

    await expirePendingBooking(propertyId);
    const property = await Property.findOne({ _id: propertyId, isPublished: true });
    if (!property) {
      return res.status(404).json({ message: 'Property not found' });
    }

    if (!['for_sale', 'for_rent'].includes(property.status)) {
      return res.status(409).json({ message: 'This property is not available for booking' });
    }

    const transactionUuid = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + PAYMENT_WINDOW_MS);
    const booking = await Booking.create({
      property: property._id,
      user: req.user._id,
      amount,
      transactionUuid,
      propertyStatusBeforeBooking: property.status,
      expiresAt,
    });

    const lockedProperty = await Property.findOneAndUpdate(
      {
        _id: property._id,
        isPublished: true,
        status: property.status,
        $or: [
          { activeBooking: null },
          { activeBooking: { $exists: false } },
        ],
      },
      {
        $set: {
          status: 'reserved',
          activeBooking: booking._id,
          activeBookingExpiresAt: expiresAt,
        },
      },
      { new: true }
    );

    if (!lockedProperty) {
      booking.status = 'failed';
      booking.paymentStatus = 'failed';
      await booking.save();
      return res.status(409).json({ message: 'This property is already being booked' });
    }

    const successUrl = new URL('/', frontendUrl);
    successUrl.searchParams.set('payment', 'success');
    successUrl.searchParams.set('bookingId', booking._id.toString());

    const failureUrl = new URL('/', frontendUrl);
    failureUrl.searchParams.set('payment', 'failure');
    failureUrl.searchParams.set('bookingId', booking._id.toString());

    const signedFieldNames = 'total_amount,transaction_uuid,product_code';
    const signature = createSignature(
      `total_amount=${amount},transaction_uuid=${transactionUuid},product_code=${esewa.productCode}`,
      esewa.secretKey
    );
    const formData = {
      amount: String(amount),
      tax_amount: '0',
      total_amount: String(amount),
      transaction_uuid: transactionUuid,
      product_code: esewa.productCode,
      product_service_charge: '0',
      product_delivery_charge: '0',
      success_url: successUrl.toString(),
      failure_url: failureUrl.toString(),
      signed_field_names: signedFieldNames,
      signature,
    };

    res.status(201).json({
      success: true,
      data: {
        bookingId: booking._id,
        amount,
        currency: 'NPR',
        paymentUrl: esewa.paymentUrl,
        formData,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getMyBookings = async (req, res, next) => {
  try {
    const bookings = await Booking.find({ user: req.user._id })
      .populate('property', 'title location price images')
      .sort({ createdAt: -1 });

    res.status(200).json({ success: true, data: bookings });
  } catch (error) {
    next(error);
  }
};

export const cancelBooking = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'A valid booking is required' });
    }

    const booking = await Booking.findOneAndUpdate(
      {
        _id: req.params.id,
        user: req.user._id,
        status: 'pending_payment',
        paymentStatus: 'pending',
      },
      { $set: { status: 'cancelled' } },
      { new: true }
    );

    if (!booking) {
      const existingBooking = await Booking.findOne({
        _id: req.params.id,
        user: req.user._id,
      }).select('status paymentStatus');

      if (!existingBooking) {
        return res.status(404).json({ message: 'Booking not found' });
      }

      return res.status(409).json({
        message: 'Only unpaid pending reservations can be cancelled online. Contact the listing team about a paid booking.',
      });
    }

    await releaseProperty(booking);

    return res.status(200).json({
      success: true,
      data: bookingResult(booking, 'Reservation cancelled. The property is available again.'),
    });
  } catch (error) {
    next(error);
  }
};

export const verifyBookingPayment = async (req, res, next) => {
  try {
    const booking = await Booking.findOne({
      _id: req.params.id,
      user: req.user._id,
    });
    if (!booking) {
      return res.status(404).json({ message: 'Booking not found' });
    }

    if (['confirmed', 'completed'].includes(booking.status)) {
      return res.status(200).json({
        success: true,
        data: bookingResult(
          booking,
          booking.status === 'completed'
            ? 'Booking completed and property availability updated.'
            : 'Booking confirmed. Your deposit is credited toward the final price.'
        ),
      });
    }

    const esewa = getEsewaConfig();
    let signedResponse;
    if (req.body.data) {
      try {
        signedResponse = decodeAndVerifyResponse(req.body.data, esewa.secretKey);
      } catch {
        return res.status(400).json({ message: 'Unable to verify the eSewa response signature' });
      }

      if (
        signedResponse.transaction_uuid !== booking.transactionUuid
        || signedResponse.product_code !== esewa.productCode
        || parseEsewaAmount(signedResponse.total_amount) !== booking.amount
      ) {
        return res.status(400).json({ message: 'The eSewa response does not match this booking' });
      }
    }

    let providerResponse;
    try {
      const response = await axios.get(esewa.statusUrl, {
        params: {
          product_code: esewa.productCode,
          total_amount: booking.amount,
          transaction_uuid: booking.transactionUuid,
        },
        timeout: 12000,
      });
      providerResponse = response.data;
    } catch (error) {
      console.error('eSewa payment verification failed:', {
        code: error.code,
        status: error.response?.status,
      });
      return res.status(502).json({
        message: 'Could not verify the payment with eSewa. Please try again.',
      });
    }

    if (
      providerResponse.product_code !== esewa.productCode
      || providerResponse.transaction_uuid !== booking.transactionUuid
      || parseEsewaAmount(providerResponse.total_amount) !== booking.amount
    ) {
      return res.status(502).json({ message: 'eSewa returned transaction details that do not match this booking' });
    }

    if (providerResponse.status === 'COMPLETE') {
      const referenceId = providerResponse.ref_id || signedResponse?.transaction_code || null;
      const confirmedBooking = await Booking.findOneAndUpdate(
        {
          _id: booking._id,
          user: req.user._id,
          status: 'pending_payment',
          paymentStatus: 'pending',
        },
        {
          $set: {
            paymentStatus: 'complete',
            referenceId,
            status: 'confirmed',
          },
        },
        { new: true }
      );

      if (!confirmedBooking) {
        const latestBooking = await Booking.findOne({
          _id: booking._id,
          user: req.user._id,
        });
        if (!latestBooking) {
          return res.status(404).json({ message: 'Booking not found' });
        }

        if (['cancelled', 'failed', 'expired'].includes(latestBooking.status)) {
          const reviewBooking = await Booking.findOneAndUpdate(
            { _id: latestBooking._id, status: latestBooking.status },
            {
              $set: {
                paymentStatus: 'complete',
                referenceId,
                status: 'payment_received_review',
              },
            },
            { new: true }
          );
          if (reviewBooking) {
            return res.status(200).json({
              success: true,
              data: bookingResult(
                reviewBooking,
                'Payment was received after the reservation ended. Contact the listing team to resolve it.'
              ),
            });
          }
        }

        return res.status(200).json({
          success: true,
          data: bookingResult(latestBooking, 'Payment status is being checked. Please refresh shortly.'),
        });
      }

      const property = await Property.findOneAndUpdate(
        {
          _id: confirmedBooking.property,
          status: 'reserved',
          activeBooking: confirmedBooking._id,
        },
        { $set: { activeBookingExpiresAt: null } },
        { new: true }
      );

      if (!property) {
        const reviewBooking = await Booking.findOneAndUpdate(
          { _id: confirmedBooking._id, status: 'confirmed' },
          { $set: { status: 'payment_received_review' } },
          { new: true }
        );

        if (reviewBooking) {
          return res.status(200).json({
            success: true,
            data: bookingResult(
              reviewBooking,
              'Payment was received, but the property reservation needs staff review.'
            ),
          });
        }

        const latestBooking = await Booking.findById(confirmedBooking._id);
        return res.status(200).json({
          success: true,
          data: bookingResult(
            latestBooking,
            latestBooking.status === 'completed'
              ? 'Booking completed and property availability updated.'
              : 'Payment was received. Contact the listing team for an update.'
          ),
        });
      }

      return res.status(200).json({
        success: true,
        data: bookingResult(
          confirmedBooking,
          'Booking confirmed. Your deposit is credited toward the final price.'
        ),
      });
    }

    if (booking.status === 'cancelled') {
      return res.status(200).json({
        success: true,
        data: bookingResult(booking, 'Reservation cancelled. No completed payment was detected.'),
      });
    }

    if (['NOT_FOUND', 'CANCELED', 'FULL_REFUND', 'PARTIAL_REFUND'].includes(providerResponse.status)) {
      booking.status = providerResponse.status === 'NOT_FOUND' ? 'expired' : 'failed';
      booking.paymentStatus = 'failed';
      await booking.save();
      await releaseProperty(booking);

      return res.status(200).json({
        success: true,
        data: bookingResult(booking, 'Payment was not completed; the property is available again.'),
      });
    }

    if (booking.expiresAt <= new Date() && providerResponse.status === 'PENDING') {
      booking.status = 'expired';
      await booking.save();
      await releaseProperty(booking);

      return res.status(200).json({
        success: true,
        data: bookingResult(booking, 'The payment session expired. Start a new booking to try again.'),
      });
    }

    return res.status(200).json({
      success: true,
      data: bookingResult(booking, 'Payment is not confirmed yet. Please check again shortly.'),
    });
  } catch (error) {
    next(error);
  }
};
