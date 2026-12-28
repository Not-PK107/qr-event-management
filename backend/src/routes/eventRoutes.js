const express = require('express');
const multer = require('multer');
const { ROLES } = require('../config/catalyst');
const { authenticate, optionalAuthenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const eventValidator = require('../validators/eventValidator');
const eventController = require('../controllers/eventController');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 } // 5 MB max poster
});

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

router.get(
  '/:id/poster',
  optionalAuthenticate,
  eventValidator.eventIdParamValidator,
  validate,
  eventController.getPoster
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

router.post(
  '/:id/poster',
  authenticate,
  authorize(ROLES.ADMIN),
  eventValidator.eventIdParamValidator,
  validate,
  upload.single('poster'),
  eventController.uploadPoster
);

module.exports = router;
