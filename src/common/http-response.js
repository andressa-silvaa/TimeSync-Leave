function success(data, meta) {
  if (meta) {
    return { success: true, data, meta };
  }

  return { success: true, data };
}

function error(code, message, details) {
  const payload = {
    success: false,
    error: {
      code,
      message,
    },
  };

  if (details !== undefined) {
    payload.error.details = details;
  }

  return payload;
}

module.exports = {
  success,
  error,
};
