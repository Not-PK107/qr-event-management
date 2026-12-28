const express = require('express');
const { ROLES } = require('../config/catalyst');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const authValidator = require('../validators/authValidator');
const authController = require('../controllers/authController');

const router = express.Router();

router.post('/signup', authValidator.signupValidator, validate, authController.signup);
router.post('/login', authValidator.loginValidator, validate, authController.login);
router.post('/logout', authController.logout);

router.get('/me', authenticate, authController.getMe);
router.patch(
  '/me',
  authenticate,
  authValidator.updateProfileValidator,
  validate,
  authController.updateMe
);

router.get(
  '/users',
  authenticate,
  authorize(ROLES.ADMIN),
  authValidator.listUsersValidator,
  validate,
  authController.listUsers
);

router.patch(
  '/users/:id',
  authenticate,
  authorize(ROLES.ADMIN),
  authValidator.updateUserAdminValidator,
  validate,
  authController.updateUser
);

module.exports = router;
