"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { AuthScreen } from "@/components/auth-screen";

export function HomeEntry() {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();

  useEffect(() => {
    if (session?.user) {
      router.replace("/lobby");
    }
  }, [router, session?.user]);

  if (isPending) {
    return (
      <main className="page-shell">
        <section className="panel">
          <div className="panel-body stack">
            <h2 className="section-title">Loading</h2>
            <p className="muted">Checking session...</p>
          </div>
        </section>
      </main>
    );
  }

  if (session?.user) {
    return null;
  }

  return <AuthScreen />;
}
