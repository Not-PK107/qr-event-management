const express = require('express');
const { ROLES } = require('../config/catalyst');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const staffValidator = require('../validators/staffValidator');
const staffController = require('../controllers/staffController');

const router = express.Router();

router.post(
  '/assign',
  authenticate,
  authorize(ROLES.ADMIN),
  staffValidator.assignStaffValidator,
  validate,
  staffController.assignStaff
);

router.delete(
  '/assign/:id',
  authenticate,
  authorize(ROLES.ADMIN),
  staffValidator.assignmentIdValidator,
  validate,
  staffController.removeStaff
);

router.get(
  '/event/:eventId',
  authenticate,
  authorize(ROLES.ADMIN),
  staffValidator.eventIdValidator,
  validate,
  staffController.listEventStaff
);

router.get(
  '/my-events',
  authenticate,
  authorize(ROLES.STAFF, ROLES.ADMIN),
  staffController.listMyAssignedEvents
);

router.post(
  '/checkin',
  authenticate,
  authorize(ROLES.STAFF, ROLES.ADMIN),
  staffValidator.checkInValidator,
  validate,
  staffController.checkIn
);

module.exports = router;
