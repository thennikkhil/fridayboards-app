import Link from "next/link"

export function InviteConfirmation({
  name,
  scope,
  accept,
}: {
  name: string
  scope: "board" | "workspace"
  accept: () => Promise<void>
}) {
  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24 }}>
      <form
        action={accept}
        style={{ maxWidth: 380, textAlign: "center", display: "grid", gap: 16 }}
      >
        <h1 style={{ fontSize: 24, margin: 0 }}>Join “{name}”?</h1>
        <p style={{ margin: 0, opacity: 0.7 }}>
          {scope === "board"
            ? "This invite lets you view and edit this board only."
            : "This invite lets you view and edit every board in this space."}
        </p>
        <button
          type="submit"
          style={{
            padding: "12px 20px",
            borderRadius: 10,
            border: 0,
            background: "#24231f",
            color: "#fff",
            cursor: "pointer",
          }}
        >
          Join {scope === "board" ? "board" : "space"}
        </button>
        <Link href="/dashboard" style={{ fontSize: 14, opacity: 0.7 }}>
          Back to dashboard
        </Link>
      </form>
    </main>
  )
}

export function InactiveInvite() {
  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24 }}>
      <div style={{ maxWidth: 380, textAlign: "center" }}>
        <h1>This invite is no longer active</h1>
        <p>Ask the person who shared it for a new link.</p>
        <Link href="/dashboard">Go to dashboard</Link>
      </div>
    </main>
  )
}
