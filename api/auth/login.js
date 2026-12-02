const bcrypt = require("bcryptjs");
const { createHash, randomBytes, randomInt } = require("node:crypto");
const {
  database,
  bootstrapAdmin,
  normalizeDni,
  isConfigError,
  sendError
} = require("../_lib");
const { sendLoginCodeEmail } = require("../../lib/two-factor");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return sendError(res, 405, "Método no permitido.");
  try {
    await bootstrapAdmin();
    const { dni: inputDni, password } = req.body || {};
    const dni = normalizeDni(inputDni);
    if (!dni || typeof password !== "string") {
      return sendError(res, 400, "DNI o contraseña incorrectos.");
    }
    const query = database();
    const rows = await query`SELECT dni, name, email, role, password_hash, session_version
      FROM accounts WHERE dni = ${dni}`;
    if (!rows[0] || !(await bcrypt.compare(password, rows[0].password_hash))) {
      return sendError(res, 401, "DNI o contraseña incorrectos.");
    }
    const { password_hash, ...account } = rows[0];
    const code = String(randomInt(100000, 1000000));
    const challengeId = randomBytes(32).toString("base64url");
    const codeHash = createHash("sha256").update(code).digest("hex");
    await query`INSERT INTO login_challenges
      (challenge_id, dni, code_hash, expires_at)
      VALUES (${challengeId}, ${dni}, ${codeHash}, NOW() + INTERVAL '10 minutes')
      ON CONFLICT (challenge_id) DO NOTHING`;
    try {
      await sendLoginCodeEmail(account.email, code);
    } catch (error) {
      await query`DELETE FROM login_challenges WHERE challenge_id = ${challengeId}`;
      throw error;
    }
    return res.status(200).json({ requires2fa: true, challengeId, dni });
  } catch (error) {
    console.error("Login failed:", error.message);
    return sendError(
      res,
      isConfigError(error) ? 503 : 500,
      isConfigError(error) ? error.message : "No se pudo iniciar sesión. Comprueba la configuración del servidor."
    );
  }
};
