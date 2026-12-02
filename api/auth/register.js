const { sendError } = require("../_lib");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return sendError(res, 405, "Método no permitido.");
  return sendError(res, 403, "El registro de nuevas cuentas está deshabilitado.");
};
