const { body, param, query } = require('express-validator');
const { REGISTRATION_STATUS } = require('../config/catalyst');

const createRegistrationValidator = [
  body('event_id').isNumeric().withMessage('Valid event_id is required')
];

const registrationIdParamValidator = [
  param('id').isNumeric().withMessage('Invalid registration ID')
];

const eventRegistrationsValidator = [
  param('eventId').isNumeric().withMessage('Invalid event ID'),
  query('status').optional().isIn(Object.values(REGISTRATION_STATUS)),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 })
];

module.exports = {
  createRegistrationValidator,
  registrationIdParamValidator,
  eventRegistrationsValidator
};
