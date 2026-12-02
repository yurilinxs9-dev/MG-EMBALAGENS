import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import PasswordRecovery from "./PasswordRecovery";

const auth = vi.hoisted(() => ({
  resetPasswordForEmail: vi.fn(),
  exchangeCodeForSession: vi.fn(),
  verifyOtp: vi.fn(),
  getSession: vi.fn(),
  updateUser: vi.fn(),
  signOut: vi.fn(),
}));
const accountAuth = vi.hoisted(() => ({
  getSession: vi.fn(), updateUser: vi.fn(), reauthenticate: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({
  getRecoveryAuth: () => auth,
  supabase: { auth: accountAuth },
  resetPasswordPath: "/auth/redefinir-senha",
}));

function openPage(mode: "request" | "reset", query = "") {
  window.history.replaceState(null, "", "/auth/redefinir-senha" + query);
  render(<MemoryRouter><PasswordRecovery mode={mode} /></MemoryRouter>);
}
beforeEach(() => vi.resetAllMocks());
afterEach(cleanup);

const sales = { id: "vendas", email: "vendas@example.com" };
function openAccount() {
  render(<MemoryRouter><PasswordRecovery mode="account" account={sales} /></MemoryRouter>);
}
function submitNewPassword() {
  for (const label of ["Nova senha", "Confirmar nova senha"]) {
    fireEvent.change(screen.getByLabelText(label), { target: { value: "Exemplo1234" } });
  }
  fireEvent.click(screen.getByRole("button", { name: "Salvar nova senha" }));
}
it("altera a senha somente da conta conectada, sem enviar um link", async () => {
  accountAuth.getSession.mockResolvedValue({ data: { session: { user: sales } } });
  accountAuth.updateUser.mockResolvedValue({ error: null });
  openAccount();
  submitNewPassword();
  expect(await screen.findByText("Senha alterada")).toBeInTheDocument();
  expect(accountAuth.updateUser).toHaveBeenCalledWith({ password: "Exemplo1234" });
  expect(auth.resetPasswordForEmail).not.toHaveBeenCalled();
});
it("bloqueia a troca quando a sessão mudou de conta", async () => {
  accountAuth.getSession.mockResolvedValue({ data: { session: { user: { id: "outra" } } } });
  openAccount();
  submitNewPassword();
  expect(await screen.findByRole("alert")).toHaveTextContent(/sessão/i);
  expect(accountAuth.updateUser).not.toHaveBeenCalled();
});
it("usa o código de reautenticação quando o servidor o exige", async () => {
  accountAuth.getSession.mockResolvedValue({ data: { session: { user: sales } } });
  accountAuth.updateUser.mockResolvedValueOnce({ error: { status: 403, code: "reauthentication_needed" } }).mockResolvedValue({ error: null });
  accountAuth.reauthenticate.mockResolvedValue({ error: null });
  openAccount();
  submitNewPassword();
  fireEvent.change(await screen.findByLabelText("Código de confirmação"), { target: { value: "654321" } });
  fireEvent.click(screen.getByRole("button", { name: "Salvar nova senha" }));
  expect(await screen.findByText("Senha alterada")).toBeInTheDocument();
  expect(accountAuth.updateUser).toHaveBeenLastCalledWith({ password: "Exemplo1234", nonce: "654321" });
});
it("só abre a troca por código de recuperação depois da verificação do Supabase", async () => {
  auth.verifyOtp.mockResolvedValueOnce({ error: { code: "otp_expired" }, data: {} })
    .mockResolvedValueOnce({ error: null, data: { session: { user: sales } } });
  openPage("request");
  fireEvent.click(screen.getByRole("button", { name: "Tenho um código por e-mail" }));
  fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: sales.email } });
  fireEvent.change(screen.getByLabelText("Código de recuperação"), { target: { value: "123456" } });
  fireEvent.click(screen.getByRole("button", { name: "Verificar código" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(/inválido|expirado/i);
  expect(screen.queryByLabelText("Nova senha")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Verificar código" }));
  expect(await screen.findByLabelText("Nova senha")).toBeInTheDocument();
  expect(auth.verifyOtp).toHaveBeenCalledWith({ email: sales.email, token: "123456", type: "recovery" });
});

it.each([null, { code: "user_not_found" }])("abre a verificação por código após o pedido sem revelar o cadastro (%j)", async error => {
  auth.resetPasswordForEmail.mockResolvedValue({ error });
  openPage("request");
  fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: "teste@example.com" } });
  fireEvent.click(screen.getByRole("button", { name: "Enviar código" }));
  expect(await screen.findByText(/se houver uma conta/i)).toBeInTheDocument();
  expect(screen.getByLabelText("Código de recuperação")).toBeInTheDocument();
  expect(screen.getByLabelText("E-mail")).toHaveValue("teste@example.com");
  expect(screen.queryByLabelText("Nova senha")).not.toBeInTheDocument();
  expect(auth.resetPasswordForEmail).toHaveBeenCalledWith("teste@example.com", {
    redirectTo: window.location.origin + "/auth/redefinir-senha",
  });
});

it("informa o limite de envio e permite usar um código que já chegou", async () => {
  auth.resetPasswordForEmail.mockResolvedValue({ error: { status: 429 } });
  openPage("request");
  fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: sales.email } });
  fireEvent.click(screen.getByRole("button", { name: "Enviar código" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(/limite de envio/i);
  fireEvent.click(screen.getByRole("button", { name: "Tenho um código por e-mail" }));
  expect(screen.getByLabelText("Código de recuperação")).toBeInTheDocument();
  expect(screen.getByLabelText("E-mail")).toHaveValue(sales.email);
  expect(auth.resetPasswordForEmail).toHaveBeenCalledTimes(1);
});

it.each(["", "?error=access_denied", "?code=expirado"])("recusa um link inválido mesmo com sessão anterior (%s)", async query => {
  auth.getSession.mockResolvedValue({ data: { session: { user: { id: "outra" } } } });
  auth.exchangeCodeForSession.mockResolvedValue({ data: {}, error: { message: "expired" } });
  openPage("reset", query);
  expect(await screen.findByText(/link inválido ou vencido/i)).toBeInTheDocument();
  expect(screen.queryByLabelText("Nova senha")).not.toBeInTheDocument();
  expect(auth.updateUser).not.toHaveBeenCalled();
});

it("valida o código e a confirmação antes de salvar a senha da conta verificada", async () => {
  const session = { user: { id: "conta-do-link", email: "teste@example.com" } };
  auth.exchangeCodeForSession.mockResolvedValue({ data: { session, redirectType: "recovery" }, error: null });
  auth.getSession.mockResolvedValue({ data: { session }, error: null });
  auth.updateUser.mockResolvedValue({ error: null });
  auth.signOut.mockResolvedValue({ error: null });
  openPage("reset", "?code=valido");
  fireEvent.change(await screen.findByLabelText("Nova senha"), { target: { value: "Exemplo1234" } });
  fireEvent.change(screen.getByLabelText("Confirmar nova senha"), { target: { value: "Diferente123" } });
  fireEvent.click(screen.getByRole("button", { name: "Salvar nova senha" }));
  expect(await screen.findByText(/senhas não coincidem/i)).toBeInTheDocument();
  expect(auth.updateUser).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("Confirmar nova senha"), { target: { value: "Exemplo1234" } });
  fireEvent.click(screen.getByRole("button", { name: "Salvar nova senha" }));
  expect(await screen.findByText("Senha alterada")).toBeInTheDocument();
  expect(auth.updateUser).toHaveBeenCalledWith({ password: "Exemplo1234" });
  await waitFor(() => expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" }));
});

it("não altera outra conta se a sessão mudar enquanto o formulário estiver aberto", async () => {
  auth.exchangeCodeForSession.mockResolvedValue({ data: { session: { user: { id: "primeira" } } }, error: null });
  auth.getSession.mockResolvedValue({ data: { session: { user: { id: "outra" } } } });
  openPage("reset", "?code=valido");
  fireEvent.change(await screen.findByLabelText("Nova senha"), { target: { value: "Exemplo1234" } });
  fireEvent.change(screen.getByLabelText("Confirmar nova senha"), { target: { value: "Exemplo1234" } });
  fireEvent.click(screen.getByRole("button", { name: "Salvar nova senha" }));
  expect(await screen.findByText(/link inválido ou vencido/i)).toBeInTheDocument();
  expect(auth.updateUser).not.toHaveBeenCalled();
});
