"use client";

/** Last-resort error screen (errors in the app layout itself). Keeps a reference code for the logs. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", display: "flex", minHeight: "100vh", alignItems: "center", justifyContent: "center", background: "#f8f9ff", color: "#0f172a", margin: 0 }}>
        <div style={{ maxWidth: 440, padding: 24, background: "white", border: "1px solid #e2e8f0", borderRadius: 16 }}>
          <h1 style={{ fontSize: 18, margin: "0 0 8px" }}>Something went wrong loading ApplyMate</h1>
          <p style={{ fontSize: 14, color: "#475569", margin: "0 0 16px" }}>
            If this keeps happening, check the logs in Vercel (Project → Logs).{error.digest ? ` Reference code: ${error.digest}` : ""}
          </p>
          <div style={{ display: "flex", gap: 8 }}>
            <button onClick={reset} style={{ padding: "8px 14px", borderRadius: 8, border: "none", background: "#4f46e5", color: "white", cursor: "pointer" }}>Try again</button>
            <a href="/login" style={{ padding: "8px 14px", borderRadius: 8, border: "1px solid #e2e8f0", color: "#0f172a", textDecoration: "none" }}>Back to sign in</a>
          </div>
        </div>
      </body>
    </html>
  );
}
