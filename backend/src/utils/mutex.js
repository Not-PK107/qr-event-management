const locks = new Map();

/**
 * Serialize async operations for a given resource key within the AppSail instance.
 */
async function withLock(key, fn) {
  const previous = locks.get(key) || Promise.resolve();
  let release;
  const current = new Promise((resolve) => {
    release = resolve;
  });

  const chained = previous.then(() => current);
  locks.set(key, chained);

  await previous;
  try {
    return await fn();
  } finally {
    release();
    if (locks.get(key) === chained) {
      locks.delete(key);
    }
  }
}

module.exports = { withLock };
