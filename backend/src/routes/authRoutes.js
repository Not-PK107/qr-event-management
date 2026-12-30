const express = require('express');
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const authValidator = require('../validators/authValidator');
const authController = require('../controllers/authController');

const router = express.Router();

router.post('/signup', authValidator.signupValidator, validate, authController.signup);
router.post('/login', authValidator.loginValidator, validate, authController.login);
router.post('/logout', authController.logout);
router.post('/catalyst-sync', authController.catalystSync);
router.get('/zoho', authController.startZohoOAuth);
router.get('/zoho/callback', authController.handleZohoOAuthCallback);

router.get('/me', authenticate, authController.getMe);
router.patch(
  '/me',
  authenticate,
  authValidator.updateProfileValidator,
  validate,
  authController.updateMe
);

module.exports = router;
