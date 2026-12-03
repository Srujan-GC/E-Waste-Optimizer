
"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setError("");
    setLoading(true);

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password
    });

    setLoading(false);

    if (error) {
      setError(error.message);
      return;
    }

    router.replace("/dashboard");
    router.refresh();
  }

  return (
    <main className="auth-page">
      <div className="auth-background-circle circle-one" />
      <div className="auth-background-circle circle-two" />

      <div className="auth-container">

        <Link href="/" className="auth-brand">
          <span className="brand-icon">♻</span>
          <span>EcoWard<span className="brand-highlight"> Bengaluru</span></span>
        </Link>

        <section className="auth-card">

          <div className="auth-heading">
            <div className="auth-icon">🌿</div>

            <p className="auth-eyebrow">WELCOME BACK</p>

            <h1>Welcome back!</h1>

            <p>
              Sign in to continue your journey towards
              a cleaner and greener Bengaluru.
            </p>
          </div>

          <form onSubmit={handleLogin} className="auth-form">

            <div className="auth-field">
              <label htmlFor="email">Email address</label>

              <input
                id="email"
                type="email"
                placeholder="Enter your email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                required
              />
            </div>

            <div className="auth-field">
              <label htmlFor="password">Password</label>

              <div className="password-wrapper">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                />

                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            {error && (
              <div className="auth-error" role="alert">
                {error}
              </div>
            )}

            <button
              type="submit"
              className="auth-submit"
              disabled={loading}
            >
              {loading ? "Signing in..." : "Login to EcoWard →"}
            </button>

          </form>

          <div className="auth-divider">
            <span>OR</span>
          </div>

          <p className="auth-switch">
            Don&apos;t have an account?
            <Link href="/register"> Create an account</Link>
          </p>

        </section>

        <p className="auth-footer">
          ♻ Together for a cleaner Bengaluru
        </p>

      </div>
    </main>
  );
}
