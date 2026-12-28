const { body, param, query } = require('express-validator');
const { ROLES } = require('../config/catalyst');

const signupValidator = [
  body('name')
    .trim()
    .isLength({ min: 2, max: 120 })
    .withMessage('Name must be between 2 and 120 characters'),
  body('email').trim().isEmail().withMessage('Valid email is required'),
  body('password')
    .isLength({ min: 6, max: 128 })
    .withMessage('Password must be at least 6 characters'),
  body('account_type').optional().isIn(['ADMIN', 'PARTICIPANT']).withMessage('Invalid account type'),
  body('admin_passkey').optional().isString()
];

const loginValidator = [
  body('email').trim().isEmail().withMessage('Valid email is required'),
  body('password').notEmpty().withMessage('Password is required'),
  body('account_type').optional().isIn(['ADMIN', 'PARTICIPANT']).withMessage('Invalid account type'),
  body('admin_passkey').optional().isString()
];

const updateProfileValidator = [
  body('name')
    .trim()
    .isLength({ min: 2, max: 120 })
    .withMessage('Name must be between 2 and 120 characters')
];

const listUsersValidator = [
  query('role').optional().isIn(Object.values(ROLES)).withMessage('Invalid role filter'),
  query('search').optional().isString().trim().isLength({ max: 100 }),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 })
];

const updateUserAdminValidator = [
  param('id').isNumeric().withMessage('Invalid user ID'),
  body('role').optional().isIn(Object.values(ROLES)).withMessage('Invalid role'),
  body('status').optional().isIn(['ACTIVE', 'INACTIVE']).withMessage('Invalid status')
];

const verifyAdminPasskeyValidator = [
  body('admin_passkey').isString().notEmpty().withMessage('Admin passkey is required')
];

module.exports = {
  signupValidator,
  loginValidator,
  verifyAdminPasskeyValidator,
  updateProfileValidator,
  listUsersValidator,
  updateUserAdminValidator
};
