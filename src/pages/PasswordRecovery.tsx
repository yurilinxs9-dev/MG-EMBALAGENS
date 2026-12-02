import { FormEvent, useEffect, useRef, useState } from "react";
import type { AuthTokenResponse } from "@supabase/supabase-js";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getRecoveryAuth, resetPasswordPath, supabase } from "@/integrations/supabase/client";

type Props = { mode: "request" | "reset"; account?: never } | { mode: "account"; account: { id: string; email?: string } };
type Step = "request" | "checking" | "otp" | "invalid" | "reset" | "done";

export default function PasswordRecovery({ mode, account }: Props) {
  const [step, setStep] = useState<Step>(mode === "account" ? "reset" : mode === "reset" ? "checking" : "request");
  const [email, setEmail] = useState(account?.email ?? "");
  const [otp, setOtp] = useState("");
  const [needsNonce, setNeedsNonce] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [verifiedId, setVerifiedId] = useState(account?.id ?? "");
  const exchange = useRef<Promise<AuthTokenResponse> | null>(null);

  useEffect(() => {
    if (mode !== "reset") return;
    if (!exchange.current) {
      const url = new URL(window.location.href);
      const code = url.searchParams.get("code");
      window.history.replaceState(window.history.state, "", url.pathname);
      if (!code || url.searchParams.has("error")) {
        setStep("invalid");
        return;
      }
      exchange.current = getRecoveryAuth().exchangeCodeForSession(code);
    }
    let active = true;
    exchange.current.then(({ data, error }) => {
      if (!active) return;
      if (error || !data.session?.user) { setStep("invalid"); return; }
      setVerifiedId(data.session.user.id);
      setEmail(data.session.user.email ?? "");
      setStep("reset");
    }).catch(() => { if (active) setStep("invalid"); });
    return () => { active = false; };
  }, [mode]);

  async function sendConfirmationCode() {
    const auth = mode === "account" ? supabase.auth : getRecoveryAuth();
    const { data } = await auth.getSession();
    if (!verifiedId || data.session?.user.id !== verifiedId) {
      setMessage("A sessão mudou. Abra o formulário novamente.");
      return;
    }
    const { error } = await auth.reauthenticate();
    if (error) {
      setMessage(error.status === 429 ? "Aguarde um pouco antes de solicitar outro código." : "Não foi possível enviar o código de confirmação.");
      return;
    }
    setNeedsNonce(true);
    setOtp("");
    setMessage("O Supabase enviou um código de confirmação para o e-mail da conta.");
  }

  async function resend() {
    setBusy(true);
    try { await sendConfirmationCode(); }
    catch { setMessage("Não foi possível reenviar o código."); }
    finally { setBusy(false); }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setMessage("");
    if (step === "reset" && password !== confirmation) {
      setMessage("As senhas não coincidem.");
      return;
    }
    setBusy(true);
    try {
      const auth = mode === "account" ? supabase.auth : getRecoveryAuth();
      if (step === "request") {
        const { error } = await auth.resetPasswordForEmail(email.trim(), {
          redirectTo: window.location.origin + resetPasswordPath,
        });
        if (error && error.status === 429) {
          setMessage("O limite de envio foi atingido. Se já recebeu um código, use-o abaixo. Para solicitar outro, aguarde e tente mais tarde.");
          return;
        }
        if (error && error.code !== "user_not_found") throw error;
        setOtp("");
        setStep("otp");
      } else if (step === "otp") {
        if (!/^\d{6,10}$/.test(otp)) {
          setMessage("Digite o código numérico enviado por e-mail.");
          return;
        }
        const { data, error } = await auth.verifyOtp({ email: email.trim(), token: otp, type: "recovery" });
        if (error || !data.session?.user) {
          setMessage(error?.status === 429 ? "Aguarde antes de tentar novamente." : "Código inválido ou expirado.");
          return;
        }
        setVerifiedId(data.session.user.id);
        setEmail(data.session.user.email ?? "");
        setOtp("");
        setStep("reset");
      } else if (step === "reset") {
        const { data } = await auth.getSession();
        if (!verifiedId || data.session?.user.id !== verifiedId) {
          if (mode === "account") setMessage("A sessão mudou. Volte ao painel e confira a conta conectada.");
          else setStep("invalid");
          return;
        }
        const { error } = await auth.updateUser(needsNonce ? { password, nonce: otp } : { password });
        if (error) {
          if (error.code === "reauthentication_needed" && !needsNonce) {
            await sendConfirmationCode();
            return;
          }
          if (needsNonce && (error.code === "reauthentication_not_valid" || error.code === "otp_expired" || error.code === "reauthentication_needed")) {
            setMessage("Código de confirmação inválido ou expirado. Confira o e-mail ou solicite outro código.");
            return;
          }
          if (error.status === 401 || error.status === 403) {
            if (mode === "account") setMessage("A sessão não permite esta alteração. Entre novamente na sua conta.");
            else setStep("invalid");
            return;
          }
          if (error.code === "weak_password" || error.code === "same_password") {
            setMessage("Escolha uma senha mais forte e diferente da anterior.");
            return;
          }
          throw error;
        }
        setPassword("");
        setConfirmation("");
        setOtp("");
        setStep("done");
        if (mode !== "account") await auth.signOut({ scope: "local" }).catch(() => {});
      }
    } catch {
      setMessage("Não foi possível concluir a solicitação. Tente novamente em instantes.");
    } finally {
      setBusy(false);
    }
  }

  const titles: Record<Step, string> = {
    request: "Esqueci minha senha", checking: "Verificando o link…",
    otp: "Verificar código de recuperação", invalid: "Link inválido ou vencido",
    reset: mode === "account" ? "Alterar minha senha" : "Definir nova senha", done: "Senha alterada",
  };
  return (
    <main className="min-h-screen grid place-items-center bg-neutral-100 px-5 py-10">
      <section className="w-full max-w-md space-y-5 rounded-2xl border bg-white p-7 shadow-lg sm:p-10">
        <div className="flex items-center gap-3 text-sm font-semibold text-neutral-700">
          <img src="/logo-mg.png" alt="" className="h-10 w-10 object-contain" />MG Embalagens
        </div>
        <h1 className="text-2xl font-extrabold text-neutral-900">{titles[step]}</h1>
        {step === "invalid" && <p>Solicite um código de recuperação para definir sua nova senha.</p>}
        {step === "done" && <p>Você já pode entrar com a nova senha.</p>}
        {(step === "request" || step === "otp" || step === "reset") && (
          <form onSubmit={submit} className="space-y-4">
            {step !== "reset" ? (
              <>
                <p className="text-sm text-neutral-600">{step === "otp" ? "Se houver uma conta com esse e-mail, confira a caixa de entrada e a pasta de spam. Digite o código da mensagem mais recente." : "Informe o e-mail da sua conta para receber um código de recuperação."}</p>
                <div className="space-y-1">
                  <Label htmlFor="recovery-email">E-mail</Label>
                  <Input id="recovery-email" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} />
                </div>
                {step === "otp" && (
                  <div className="space-y-1">
                    <Label htmlFor="recovery-otp">Código de recuperação</Label>
                    <Input id="recovery-otp" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,10}" maxLength={10} required value={otp} onChange={e => setOtp(e.target.value.trim())} />
                  </div>
                )}
              </>
            ) : (
              <>
                {email && <p className="text-sm text-neutral-600">Conta: {email}</p>}
                {needsNonce && (
                  <div className="space-y-1">
                    <Label htmlFor="reauth-nonce">Código de confirmação</Label>
                    <Input id="reauth-nonce" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,10}" maxLength={10} required value={otp} onChange={e => setOtp(e.target.value.trim())} />
                    <button type="button" className="text-sm text-red-700 hover:underline" disabled={busy} onClick={resend}>Reenviar código</button>
                  </div>
                )}
                <div className="space-y-1">
                  <Label htmlFor="new-password">Nova senha</Label>
                  <Input id="new-password" type="password" autoComplete="new-password" minLength={6} required value={password} onChange={e => setPassword(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="confirm-password">Confirmar nova senha</Label>
                  <Input id="confirm-password" type="password" autoComplete="new-password" minLength={6} required value={confirmation} onChange={e => setConfirmation(e.target.value)} />
                </div>
              </>
            )}
            {message && <p role="alert" className="text-sm text-red-700">{message}</p>}
            <Button type="submit" disabled={busy} className="w-full red-gradient text-white">
              {busy ? "Aguarde…" : step === "request" ? "Enviar código" : step === "otp" ? "Verificar código" : "Salvar nova senha"}
            </Button>
          </form>
        )}
        {step === "request" && (
          <button type="button" disabled={busy} className="block text-sm font-semibold text-red-700 hover:underline" onClick={() => { setMessage(""); setOtp(""); setStep("otp"); }}>Tenho um código por e-mail</button>
        )}
        {step === "otp" && (
          <button type="button" disabled={busy} className="block text-sm font-semibold text-red-700 hover:underline" onClick={() => { setMessage(""); setOtp(""); setStep("request"); }}>Solicitar novo código</button>
        )}
        {step === "invalid" && <Link className="block font-semibold text-red-700 hover:underline" to="/auth/esqueci-minha-senha">Solicitar um código</Link>}
        <Link className="block text-sm text-neutral-600 hover:underline" to={mode === "account" ? "/" : "/auth"}>{mode === "account" ? "Voltar ao painel" : "Voltar ao login"}</Link>
      </section>
    </main>
  );
}
