import { useState, type FormEvent } from "react";
import { supabase } from "@/lib/supabase";

export default function Login() {
  const [msg, setMsg] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const { error } = await supabase!.auth.signInWithPassword({ email: f.email, password: f.password });
    setMsg(error ? "Anmeldung fehlgeschlagen." : "");
  }
  return (
    <form onSubmit={submit} className="max-w-sm mx-auto mt-32 grid gap-3 bg-white border border-line rounded-3xl p-8">
      <h1 className="text-2xl font-extrabold">Admin-Login</h1>
      <input className="border border-line rounded-xl px-4 py-3" name="email" type="email" placeholder="E-Mail" required autoComplete="username" />
      <input className="border border-line rounded-xl px-4 py-3" name="password" type="password" placeholder="Passwort" required autoComplete="current-password" />
      <button className="btn btn-signal">Anmelden</button>
      {msg && <p className="text-signal">{msg}</p>}
    </form>
  );
}
