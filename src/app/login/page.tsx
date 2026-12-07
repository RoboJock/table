"use client";

import { Suspense } from "react";
import { LoginForm } from "../../components/LoginForm";

export default function Page() {
  return (
    <Suspense fallback={<p className="status">Loading…</p>}>
      <LoginForm />
    </Suspense>
  );
}
