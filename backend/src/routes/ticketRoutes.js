const express = require('express');
const { param } = require('express-validator');
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const ticketController = require('../controllers/ticketController');

const router = express.Router();

router.get('/me', authenticate, ticketController.getMyTickets);

router.post(
  '/:id/qr',
  authenticate,
  [param('id').isNumeric().withMessage('Invalid ticket ID')],
  validate,
  ticketController.getTicketQr
);

module.exports = router;
