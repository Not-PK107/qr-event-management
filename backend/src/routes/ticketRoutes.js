const express = require('express');
const { param } = require('express-validator');
const { ROLES } = require('../config/catalyst');
const { authenticate, authorize } = require('../middleware/auth');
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

router.patch(
  '/:id/revoke',
  authenticate,
  authorize(ROLES.ADMIN),
  [param('id').isNumeric().withMessage('Invalid ticket ID')],
  validate,
  ticketController.revokeTicket
);

module.exports = router;
