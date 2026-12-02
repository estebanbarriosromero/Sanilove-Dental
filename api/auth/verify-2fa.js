const { createHash } = require("node:crypto");
const {
  database,
  bootstrapAdmin,
  sendError,
  authCookie,
  signSession
} = require("../_lib");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return sendError(res, 405, "Método no permitido.");
  const { challengeId, dni, code } = req.body || {};
  if (
    typeof challengeId !== "string" ||
    !/^[A-Za-z0-9_-]{43}$/.test(challengeId) ||
    typeof dni !== "string" ||
    typeof code !== "string" ||
    !/^\d{6}$/.test(code)
  ) {
    return sendError(res, 400, "Introduce el código de 6 dígitos.");
  }
  try {
    await bootstrapAdmin();
    const query = database();
    const challenges = await query`SELECT c.dni, c.code_hash, c.expires_at, c.attempts,
      a.name, a.email, a.role, a.session_version
      FROM login_challenges c
      JOIN accounts a ON a.dni = c.dni
      WHERE c.challenge_id = ${challengeId} AND c.dni = ${dni}`;
    if (!challenges[0]) return sendError(res, 401, "El código ha caducado o no es válido.");
    const challenge = challenges[0];
    if (new Date(challenge.expires_at).getTime() <= Date.now()) {
      await query`DELETE FROM login_challenges WHERE challenge_id = ${challengeId}`;
      return sendError(res, 401, "El código ha caducado. Inicia sesión de nuevo.");
    }
    if (challenge.attempts >= 5) {
      await query`DELETE FROM login_challenges WHERE challenge_id = ${challengeId}`;
      return sendError(res, 429, "Demasiados intentos. Inicia sesión de nuevo.");
    }
    const codeHash = createHash("sha256").update(code).digest("hex");
    if (codeHash !== challenge.code_hash) {
      await query`UPDATE login_challenges SET attempts = attempts + 1
        WHERE challenge_id = ${challengeId}`;
      return sendError(res, 401, "Código incorrecto.");
    }
    await query`DELETE FROM login_challenges WHERE challenge_id = ${challengeId}`;
    const user = {
      dni: challenge.dni,
      name: challenge.name,
      email: challenge.email,
      role: challenge.role
    };
    const token = await signSession({ ...user, session_version: challenge.session_version });
    res.setHeader("Set-Cookie", authCookie(token, req, 60 * 60 * 24 * 7));
    return res.status(200).json({ user });
  } catch (error) {
    console.error("2FA verification failed:", error.message);
    return sendError(res, 500, "No se pudo verificar el código.");
  }
};
