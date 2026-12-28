// Stops a request with a message for the person who made it.
export function check(condition, message, status = 400) {
  if (!condition) throw Object.assign(new Error(message), { status });
}

// Express tells error handlers apart by their four parameters.
export function sendCheckErrors(err, req, res, next) {
  if (err.status) return res.status(err.status).json({ error: err.message });
  next(err);
}
