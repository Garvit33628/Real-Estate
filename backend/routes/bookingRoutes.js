import express from 'express';
import {
  cancelBooking,
  createBookingPayment,
  getBookingConfig,
  getMyBookings,
  verifyBookingPayment,
} from '../controllers/bookingController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

router.get('/config', getBookingConfig);
router.get('/mine', protect, getMyBookings);
router.post('/', protect, createBookingPayment);
router.delete('/:id', protect, cancelBooking);
router.post('/:id/verify', protect, verifyBookingPayment);

export default router;
