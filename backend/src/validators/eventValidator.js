const { body, param, query } = require('express-validator');
const { EVENT_STATUS } = require('../config/catalyst');

const listEventsValidator = [
  query('status').optional().isIn(Object.values(EVENT_STATUS)),
  query('category').optional().isString().trim().isLength({ max: 100 }),
  query('search').optional().isString().trim().isLength({ max: 100 }),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 })
];

const eventIdParamValidator = [
  param('id').isNumeric().withMessage('Invalid event ID')
];

const createEventValidator = [
  body('event_name').trim().isLength({ min: 3, max: 255 }).withMessage('Event name is required (3-255 chars)'),
  body('description').optional().isString().isLength({ max: 10000 }),
  body('category').trim().notEmpty().isLength({ max: 100 }).withMessage('Category is required'),
  body('venue').trim().notEmpty().isLength({ max: 255 }).withMessage('Venue is required'),
  body('start_datetime').notEmpty().withMessage('Start date/time is required'),
  body('end_datetime').notEmpty().withMessage('End date/time is required'),
  body('registration_deadline').notEmpty().withMessage('Registration deadline is required'),
  body('capacity').isInt({ min: 1, max: 100000 }).withMessage('Capacity must be a positive integer'),
  body('status').optional().isIn(Object.values(EVENT_STATUS))
];

const updateEventValidator = [
  param('id').isNumeric().withMessage('Invalid event ID'),
  body('event_name').optional().trim().isLength({ min: 3, max: 255 }),
  body('description').optional().isString().isLength({ max: 10000 }),
  body('category').optional().trim().notEmpty().isLength({ max: 100 }),
  body('venue').optional().trim().notEmpty().isLength({ max: 255 }),
  body('capacity').optional().isInt({ min: 1, max: 100000 }),
  body('status').optional().isIn(Object.values(EVENT_STATUS))
];

module.exports = {
  listEventsValidator,
  eventIdParamValidator,
  createEventValidator,
  updateEventValidator
};
