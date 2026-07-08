// URL do WhatsApp já com a mensagem + link público da proposta (onde o cliente
// visualiza e aceita). publicToken opcional: se ausente, manda só a saudação.
export function formatWhatsAppUrl(phone: string, clienteNome?: string, publicToken?: string | null) {
  const digits = phone.replace(/\D/g, "");
  const number = digits.startsWith("55") ? digits : `55${digits}`;

  const link = publicToken ? `${window.location.origin}/p/${publicToken}` : "";
  const saudacao = clienteNome
    ? `Olá ${clienteNome}! Tudo bem? Segue nossa proposta comercial.`
    : "Olá! Segue nossa proposta comercial.";
  const partes = [saudacao];
  if (link) partes.push(`Você pode visualizar e aceitar por aqui:\n${link}`);
  partes.push("Qualquer dúvida estou à disposição! 😊");

  const msg = encodeURIComponent(partes.join("\n\n"));
  return `https://wa.me/${number}?text=${msg}`;
}
