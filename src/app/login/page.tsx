"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Clapperboard, Lock, Mail, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("demo@clipforge.ai");
  const [password, setPassword] = useState("••••••••••••");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, mode: "login" }),
      });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        throw new Error(data.error || "Sign in failed");
      }
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to sign in");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#0A0A0F] studio-grid-bg flex items-center justify-center p-4">
      <Card className="w-full max-w-md border-white/15 glow-violet">
        <CardHeader className="text-center">
          <Link href="/" className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 to-cyan-500">
            <Clapperboard className="h-6 w-6 text-white" />
          </Link>
          <CardTitle className="font-display text-2xl">Welcome back to ClipForge AI</CardTitle>
          <CardDescription>
            Sign in with your studio account or continue with the demo workspace.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="text-xs font-medium text-slate-300 mb-1.5 block">Email</label>
              <div className="relative">
                <Mail className="h-4 w-4 text-slate-500 absolute left-3 top-3" />
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="pl-10"
                  required
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-slate-300 mb-1.5 block">Password</label>
              <div className="relative">
                <Lock className="h-4 w-4 text-slate-500 absolute left-3 top-3" />
                <Input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pl-10"
                  required
                />
              </div>
            </div>

            {error && <p className="text-xs text-rose-400">{error}</p>}

            <Button type="submit" className="w-full" disabled={loading}>
              <Sparkles className="h-4 w-4" />
              {loading ? "Signing in..." : "Enter ClipForge Studio"}
            </Button>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setEmail("demo@clipforge.ai");
                  router.push("/dashboard");
                }}
              >
                Google (Demo)
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setEmail("demo@clipforge.ai");
                  router.push("/dashboard");
                }}
              >
                GitHub (Demo)
              </Button>
            </div>
          </form>

          <p className="mt-6 text-center text-xs text-slate-400">
            New to ClipForge AI?{" "}
            <Link href="/signup" className="text-violet-400 hover:underline font-medium">
              Create free account
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
