const express = require('express');
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const registrationValidator = require('../validators/registrationValidator');
const registrationController = require('../controllers/registrationController');

const router = express.Router();

router.post(
  '/',
  authenticate,
  registrationValidator.createRegistrationValidator,
  validate,
  registrationController.register
);

router.get('/me', authenticate, registrationController.getMyRegistrations);

router.patch(
  '/:id/cancel',
  authenticate,
  registrationValidator.registrationIdParamValidator,
  validate,
  registrationController.cancel
);

module.exports = router;
