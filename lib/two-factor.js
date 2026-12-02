const emailConfig = require("./password-reset").emailConfig;

async function sendLoginCodeEmail(email, code) {
  const { apiKey, from } = emailConfig();
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      from,
      to: [email],
      subject: "Código de acceso de Sanilove Dental",
      html: `<p>Tu código de acceso es: <strong>${code}</strong></p><p>Caduca en 10 minutos.</p>`,
      text: `Tu código de acceso de Sanilove Dental es ${code}. Caduca en 10 minutos.`
    })
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw new Error(result.message || `Resend respondió con HTTP ${response.status}.`);
  }
}

module.exports = { sendLoginCodeEmail };
