// Format response tunggal sesuai konvensi PRD 5.1:
//   { success, data, message, error }
// Frontend boleh mengandalkan bentuk ini di SETIAP endpoint, termasuk error.
export function ok(res, data, message = 'OK', status = 200) {
  return res.status(status).json({ success: true, data, message, error: null });
}

export function fail(res, status, code, message, details = null) {
  return res.status(status).json({
    success: false,
    data: null,
    message,
    error: details ? { code, details } : { code },
  });
}
