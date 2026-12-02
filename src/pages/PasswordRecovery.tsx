import { FormEvent, useEffect, useRef, useState } from "react";
import type { AuthTokenResponse } from "@supabase/supabase-js";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getRecoveryAuth, resetPasswordPath } from "@/integrations/supabase/client";

type Mode = "request" | "reset";
type Step = "request" | "checking" | "sent" | "invalid" | "reset" | "done";

export default function PasswordRecovery({ mode }: { mode: Mode }) {
  const [step, setStep] = useState<Step>(mode === "request" ? "request" : "checking");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [verifiedId, setVerifiedId] = useState("");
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
      const auth = getRecoveryAuth();
      if (step === "request") {
        const { error } = await auth.resetPasswordForEmail(email.trim(), {
          redirectTo: window.location.origin + resetPasswordPath,
        });
        if (error && error.status === 429) {
          setMessage("Aguarde um pouco antes de solicitar outro link.");
          return;
        }
        if (error && error.code !== "user_not_found") throw error;
        setStep("sent");
      } else if (step === "reset") {
        const { data } = await auth.getSession();
        if (!verifiedId || data.session?.user.id !== verifiedId) {
          setStep("invalid");
          return;
        }
        const { error } = await auth.updateUser({ password });
        if (error) {
          if (error.status === 401 || error.status === 403) { setStep("invalid"); return; }
          if (error.code === "weak_password" || error.code === "same_password") {
            setMessage("Escolha uma senha mais forte e diferente da anterior.");
            return;
          }
          throw error;
        }
        setPassword("");
        setConfirmation("");
        setStep("done");
        await auth.signOut({ scope: "local" }).catch(() => {});
      }
    } catch {
      setMessage("Não foi possível concluir a solicitação. Tente novamente em instantes.");
    } finally {
      setBusy(false);
    }
  }

  const titles: Record<Step, string> = {
    request: "Esqueci minha senha", checking: "Verificando o link…", sent: "Confira seu e-mail",
    invalid: "Link inválido ou vencido", reset: "Definir nova senha", done: "Senha alterada",
  };
  return (
    <main className="min-h-screen grid place-items-center bg-neutral-100 px-5 py-10">
      <section className="w-full max-w-md space-y-5 rounded-2xl border bg-white p-7 shadow-lg sm:p-10">
        <div className="flex items-center gap-3 text-sm font-semibold text-neutral-700">
          <img src="/logo-mg.png" alt="" className="h-10 w-10 object-contain" />MG Embalagens
        </div>
        <h1 className="text-2xl font-extrabold text-neutral-900">{titles[step]}</h1>
        {step === "sent" && <p>Se houver uma conta com esse e-mail, você receberá um link. Abra-o neste mesmo navegador.</p>}
        {step === "invalid" && <p>Solicite um novo link e abra-o no navegador em que fez o pedido.</p>}
        {step === "done" && <p>Você já pode entrar com a nova senha.</p>}
        {(step === "request" || step === "reset") && (
          <form onSubmit={submit} className="space-y-4">
            {step === "request" ? (
              <>
                <p className="text-sm text-neutral-600">Informe o e-mail que você usa para entrar no MG Embalagens.</p>
                <div className="space-y-1">
                  <Label htmlFor="recovery-email">E-mail</Label>
                  <Input id="recovery-email" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} />
                </div>
              </>
            ) : (
              <>
                {email && <p className="text-sm text-neutral-600">Conta: {email}</p>}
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
              {busy ? "Aguarde…" : step === "request" ? "Enviar link" : "Salvar nova senha"}
            </Button>
          </form>
        )}
        {step === "invalid" && <Link className="block font-semibold text-red-700 hover:underline" to="/auth/esqueci-minha-senha">Solicitar outro link</Link>}
        <Link className="block text-sm text-neutral-600 hover:underline" to="/auth">Voltar ao login</Link>
      </section>
    </main>
  );
}
