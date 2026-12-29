const express = require('express');
const { ROLES } = require('../config/catalyst');
const { authenticate, optionalAuthenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const eventValidator = require('../validators/eventValidator');
const eventController = require('../controllers/eventController');

const router = express.Router();

router.get(
  '/',
  optionalAuthenticate,
  eventValidator.listEventsValidator,
  validate,
  eventController.listEvents
);

router.get(
  '/:id',
  optionalAuthenticate,
  eventValidator.eventIdParamValidator,
  validate,
  eventController.getEvent
);

router.post(
  '/',
  authenticate,
  authorize(ROLES.ADMIN),
  eventValidator.createEventValidator,
  validate,
  eventController.createEvent
);

router.patch(
  '/:id',
  authenticate,
  authorize(ROLES.ADMIN),
  eventValidator.updateEventValidator,
  validate,
  eventController.updateEvent
);

module.exports = router;
