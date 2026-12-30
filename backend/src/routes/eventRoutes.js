const express = require('express');
const { optionalAuthenticate } = require('../middleware/auth');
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

module.exports = router;
