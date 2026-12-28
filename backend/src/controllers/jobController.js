const jobService = require('../services/jobService');
const { sendSuccess } = require('../utils/response');

async function triggerReminders(req, res, next) {
  try {
    const result = await jobService.sendUpcomingEventReminders(req.adminApp);
    return sendSuccess(res, result, 'Reminder job executed');
  } catch (err) {
    return next(err);
  }
}

module.exports = { triggerReminders };
