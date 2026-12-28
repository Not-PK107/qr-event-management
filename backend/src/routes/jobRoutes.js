const express = require('express');
const { requireCronSecret } = require('../middleware/auth');
const jobController = require('../controllers/jobController');

const router = express.Router();

router.post('/reminders', requireCronSecret, jobController.triggerReminders);

module.exports = router;
