const path = require('path');
const config = require('../config/env');
const { AppError } = require('../utils/zcql');

async function uploadEventPoster(adminApp, eventId, file) {
  if (!file) {
    throw new AppError('Poster image file is required', 400, 'FILE_REQUIRED');
  }

  const ext = path.extname(file.originalname || '.png').toLowerCase() || '.png';
  const key = `posters/event-${eventId}-${Date.now()}${ext}`;
  const bucket = adminApp.stratus().bucket(config.stratusBucket);

  await bucket.putObject(key, file.buffer, {
    contentType: file.mimetype || 'image/png',
    overwrite: true
  });

  return key;
}

async function getPosterStream(adminApp, posterKey) {
  if (!posterKey) {
    throw new AppError('Poster not found', 404, 'POSTER_NOT_FOUND');
  }
  const bucket = adminApp.stratus().bucket(config.stratusBucket);
  return await bucket.getObject(posterKey);
}

async function deletePoster(adminApp, posterKey) {
  if (!posterKey) return;
  try {
    const bucket = adminApp.stratus().bucket(config.stratusBucket);
    await bucket.deleteObject(posterKey);
  } catch (err) {
    console.warn('[Storage] Failed to delete old poster:', err.message);
  }
}

module.exports = {
  uploadEventPoster,
  getPosterStream,
  deletePoster
};
