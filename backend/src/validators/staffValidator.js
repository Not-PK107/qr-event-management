const { body, param, query } = require('express-validator');

const assignStaffValidator = [
  body('event_id').isNumeric().withMessage('Valid event_id is required'),
  body('user_id').isNumeric().withMessage('Valid user_id is required')
];

const checkInValidator = [
  body('event_id').trim().isNumeric().withMessage('Valid event_id is required'),
  body('qr_payload').optional().isString().trim().notEmpty(),
  body('ticket_id')
    .optional()
    .customSanitizer((v) => String(v ?? '').trim().replace(/^#/, ''))
    .isNumeric()
    .withMessage('ticket_id must be numeric'),
  body().custom((value) => {
    if (!value.qr_payload && !value.ticket_id) {
      throw new Error('Either qr_payload or ticket_id is required');
    }
    return true;
  })
];

const eventIdValidator = [
  param('eventId').isNumeric().withMessage('Invalid event ID')
];

const assignmentIdValidator = [
  param('id').isNumeric().withMessage('Invalid assignment ID')
];

const logsQueryValidator = [
  param('eventId').isNumeric().withMessage('Invalid event ID'),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 })
];

module.exports = {
  assignStaffValidator,
  checkInValidator,
  eventIdValidator,
  assignmentIdValidator,
  logsQueryValidator
};
