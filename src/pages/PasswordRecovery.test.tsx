import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import PasswordRecovery from "./PasswordRecovery";

const auth = vi.hoisted(() => ({
  resetPasswordForEmail: vi.fn(),
  exchangeCodeForSession: vi.fn(),
  getSession: vi.fn(),
  updateUser: vi.fn(),
  signOut: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({
  getRecoveryAuth: () => auth,
  resetPasswordPath: "/auth/redefinir-senha",
}));

function openPage(mode: "request" | "reset", query = "") {
  window.history.replaceState(null, "", "/auth/redefinir-senha" + query);
  render(<MemoryRouter><PasswordRecovery mode={mode} /></MemoryRouter>);
}
beforeEach(() => vi.resetAllMocks());
afterEach(cleanup);

it("solicita o link do MG e mostra uma resposta que preserva a privacidade do cadastro", async () => {
  auth.resetPasswordForEmail.mockResolvedValue({ error: null });
  openPage("request");
  fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: "teste@example.com" } });
  fireEvent.click(screen.getByRole("button", { name: "Enviar link" }));
  expect(await screen.findByText(/se houver uma conta/i)).toBeInTheDocument();
  expect(auth.resetPasswordForEmail).toHaveBeenCalledWith("teste@example.com", {
    redirectTo: window.location.origin + "/auth/redefinir-senha",
  });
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
