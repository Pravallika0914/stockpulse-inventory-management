const LEVELS = { error: 0, warn: 1, info: 2, debug: 3 };

function getThreshold() {
  if (process.env.NODE_ENV === 'test' && !process.env.LOG_IN_TEST) {
    return -1;
  }
  const configured = (process.env.LOG_LEVEL || 'info').toLowerCase();
  return LEVELS[configured] ?? LEVELS.info;
}

function writeLog(level, message, meta = {}) {
  if (LEVELS[level] > getThreshold()) {
    return;
  }
  const payload = {
    timestamp: new Date().toISOString(),
    level,
    message,
    ...meta,
  };
  const serialized = JSON.stringify(payload);
  if (level === 'error') {
    console.error(serialized);
  } else {
    console.log(serialized);
  }
}

module.exports = {
  error: (message, meta) => writeLog('error', message, meta),
  warn: (message, meta) => writeLog('warn', message, meta),
  info: (message, meta) => writeLog('info', message, meta),
  debug: (message, meta) => writeLog('debug', message, meta),
};
