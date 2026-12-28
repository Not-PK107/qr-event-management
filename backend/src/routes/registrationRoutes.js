const express = require('express');
const { ROLES } = require('../config/catalyst');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const registrationValidator = require('../validators/registrationValidator');
const registrationController = require('../controllers/registrationController');

const router = express.Router();

router.post(
  '/',
  authenticate,
  authorize(ROLES.PARTICIPANT, ROLES.ADMIN),
  registrationValidator.createRegistrationValidator,
  validate,
  registrationController.register
);

router.get('/me', authenticate, registrationController.getMyRegistrations);

router.get(
  '/event/:eventId',
  authenticate,
  authorize(ROLES.ADMIN),
  registrationValidator.eventRegistrationsValidator,
  validate,
  registrationController.getEventRegistrations
);

router.patch(
  '/:id/cancel',
  authenticate,
  registrationValidator.registrationIdParamValidator,
  validate,
  registrationController.cancel
);

module.exports = router;
