"use client";

import { useState } from "react";

export default function HealthCheck() {
  const [status, setStatus] = useState("");
  const loading = status === "Checking…";

  async function check() {
    setStatus("Checking…");
    try {
      const response = await fetch("/api/health", { cache: "no-store" });
      if (!response.ok || (await response.json()).status !== "ok") {
        throw new Error("Unexpected health response");
      }
      setStatus("API is online");
    } catch {
      setStatus("Check failed. Try again.");
    }
  }

  return (
    <section>
      <button onClick={check} disabled={loading}>Check API</button>
      <output>{status}</output>
    </section>
  );
}
