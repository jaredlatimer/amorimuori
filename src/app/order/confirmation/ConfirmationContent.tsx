"use client";

import { useEffect, useState } from "react";
import { referralShareMessages } from "@/lib/referral-share";
import { BUNDLE_LABEL } from "@/lib/family-bundle";

function fmt(cents: number) {
  return `$${(cents / 100).toFixed(2)}`;
}

function formatPickup(iso: string) {
  return new Date(iso).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/New_York",
    weekday: "long",
  });
}

// When > 10 min left, show absolute deadline ("Friday at 7:43 PM").
// Inside 10 min, show live M:SS countdown for urgency.
function fmtWindow(cancellableUntil: string, secsLeft: number): { text: string; urgent: boolean } {
  if (secsLeft > 600) {
    const abs = new Date(cancellableUntil).toLocaleTimeString("en-US", {
      weekday: "short", hour: "numeric", minute: "2-digit", timeZone: "America/New_York",
    });
    return { text: abs, urgent: false };
  }
  const m = Math.floor(secsLeft / 60);
  const s = String(secsLeft % 60).padStart(2, "0");
  return { text: `${m}:${s}`, urgent: true };
}

const shareButtonStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  gap: 6,
  background: "transparent",
  border: "1px solid #F8EAD533",
  color: "#F8EAD5",
  textDecoration: "none",
  padding: "12px 6px",
  borderRadius: 12,
  fontSize: 14,
  fontWeight: 700,
  cursor: "pointer",
  fontFamily: "var(--font-archivo), sans-serif",
};

function ShareIcon({ d }: { d: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={20}
      height={20}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

interface Order {
  id: string;
  code: string;
  customer_name: string;
  pickup_at: string;
  status: string;
  subtotal_cents: number;
  tip_cents: number;
  total_cents: number;
  cancellable_until: string;
  discount_cents?: number | null;
  bundle_discount_cents?: number | null;
  referral_kind?: string | null;
}

interface Item {
  pizza_name: string;
  quantity: number;
  unit_price_cents: number;
}

interface Props {
  order: Order | null;
  items: Item[];
  referralCode?: string | null;
}

export function ConfirmationContent({ order: initialOrder, items, referralCode }: Props) {
  const [codeCopied, setCodeCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [order, setOrder] = useState(initialOrder);
  const [polling, setPolling] = useState(
    initialOrder?.status === "pending_payment"
  );
  const [windowSecs, setWindowSecs] = useState(0);
  const [cancelStage, setCancelStage] = useState<
    "idle" | "confirm" | "cancelling" | "done" | "error"
  >("idle");
  const [cancelError, setCancelError] = useState("");

  // Poll until payment confirmed
  useEffect(() => {
    if (!polling || !initialOrder?.code) return;
    let tries = 0;
    const interval = setInterval(async () => {
      tries++;
      const res = await fetch(
        `/api/order-status?code=${initialOrder.code}`
      ).catch(() => null);
      if (!res) return;
      const data = await res.json().catch(() => null);
      if (data?.status && data.status !== "pending_payment") {
        setOrder((prev) => prev ? { ...prev, status: data.status } : prev);
        setPolling(false);
        clearInterval(interval);
      }
      if (tries >= 15) {
        setPolling(false);
        clearInterval(interval);
      }
    }, 2000);
    return () => clearInterval(interval);
  }, [polling, initialOrder?.code]);

  // Cancellation countdown
  useEffect(() => {
    if (!order?.cancellable_until) return;
    const tick = () => {
      const diff = new Date(order.cancellable_until).getTime() - Date.now();
      setWindowSecs(Math.max(0, Math.floor(diff / 1000)));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [order?.cancellable_until]);

  async function handleCancel() {
    if (!order) return;
    setCancelStage("cancelling");
    setCancelError("");
    try {
      const res = await fetch("/api/cancel-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: order.code }),
      });
      const data = await res.json();
      if (res.ok) {
        setOrder((prev) => prev ? { ...prev, status: "cancelled" } : prev);
        setCancelStage("done");
      } else {
        setCancelError(data.error ?? "Something went wrong");
        setCancelStage("error");
      }
    } catch {
      setCancelError("Network error");
      setCancelStage("error");
    }
  }

  if (!order) {
    return (
      <div style={{ textAlign: "center" }}>
        <p style={{ color: "#F8EAD599", fontSize: 16 }}>
          Order not found. If you were just charged, email us and we'll sort it
          out immediately.
        </p>
        <a
          href="/"
          style={{
            color: "#2F7D4F",
            textDecoration: "none",
            marginTop: 16,
            display: "block",
          }}
        >
          ← Home
        </a>
      </div>
    );
  }

  const confirmed = order.status !== "pending_payment";
  const isCancelled = order.status === "cancelled" || order.status === "refunded";
  const canCancel = order.status === "new" && windowSecs > 0 && cancelStage !== "done";

  // ── Cancelled state ─────────────────────────────────────────────────────────
  if (isCancelled) {
    return (
      <div style={{ maxWidth: 460, width: "100%", textAlign: "center" }}>
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 7,
            background: "#60403F22",
            border: "1px solid #60403F66",
            borderRadius: 100,
            padding: "6px 16px",
            fontSize: 13,
            fontWeight: 700,
            color: "#60403F",
            letterSpacing: 0.5,
            marginBottom: 24,
          }}
        >
          Order cancelled
        </div>

        <h1
          className="font-display"
          style={{ fontSize: "clamp(32px, 7vw, 52px)", fontWeight: 900, lineHeight: 1.1, margin: "0 0 8px" }}
        >
          Refund on the way.
        </h1>

        <p style={{ color: "#F8EAD5aa", fontSize: 16, marginBottom: 28 }}>
          Your full refund of <strong style={{ color: "#F8EAD5" }}>{fmt(order.total_cents)}</strong> has
          been issued. Allow 5–10 business days to appear on your statement.
        </p>

        <div
          style={{
            background: "#3A3E43",
            border: "1px solid #F8EAD514",
            borderRadius: 16,
            padding: "18px 22px",
            textAlign: "left",
            marginBottom: 28,
          }}
        >
          <span style={{ fontSize: 13, color: "#F8EAD555" }}>Order </span>
          <span className="font-display" style={{ fontSize: 22, fontWeight: 900, letterSpacing: 1 }}>
            {order.code}
          </span>
          <span style={{ fontSize: 13, color: "#F8EAD555" }}> · {fmt(order.total_cents)} refunded</span>
        </div>

        <a
          href="/order"
          style={{
            display: "inline-block",
            background: "#2F7D4F",
            color: "#F8EAD5",
            textDecoration: "none",
            padding: "14px 28px",
            borderRadius: 100,
            fontSize: 15,
            fontWeight: 700,
          }}
        >
          Order again →
        </a>

        <div style={{ marginTop: 16 }}>
          <a href="/" style={{ color: "#F8EAD544", textDecoration: "none", fontSize: 14 }}>
            ← Back to home
          </a>
        </div>
      </div>
    );
  }

  // ── Normal / confirmed state ────────────────────────────────────────────────
  return (
    <div style={{ maxWidth: 460, width: "100%", textAlign: "center" }}>
      {/* Badge */}
      <div
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 7,
          background: confirmed ? "#2F7D4F22" : "#C9A22722",
          border: `1px solid ${confirmed ? "#2F7D4F" : "#C9A22744"}`,
          borderRadius: 100,
          padding: "6px 16px",
          fontSize: 13,
          fontWeight: 700,
          color: confirmed ? "#2F7D4F" : "#C9A227",
          letterSpacing: 0.5,
          marginBottom: 24,
        }}
      >
        {confirmed ? "✓ Order confirmed" : "⏳ Confirming payment…"}
      </div>

      {/* Heading */}
      <h1
        className="font-display"
        style={{
          fontSize: "clamp(32px, 7vw, 52px)",
          fontWeight: 900,
          lineHeight: 1.1,
          margin: "0 0 8px",
        }}
      >
        {confirmed
          ? new Date(order.pickup_at).toLocaleDateString("en-CA", { timeZone: "America/New_York" }) ===
            new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" })
            ? "See you tonight!"
            : `See you ${new Date(order.pickup_at).toLocaleDateString("en-US", { weekday: "long", timeZone: "America/New_York" })}!`
          : "Hang tight…"}
      </h1>

      {confirmed && (
        <p style={{ color: "#F8EAD5aa", fontSize: 16, marginBottom: 28 }}>
          Your receipt and the pickup address are on their way to your email.
        </p>
      )}

      {/* Order card */}
      <div
        style={{
          background: "#F8EAD5",
          color: "#484D52",
          borderRadius: 20,
          padding: "24px 26px",
          textAlign: "left",
          marginTop: 8,
        }}
      >
        {/* Order code + pickup */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            marginBottom: 20,
            gap: 12,
          }}
        >
          <div>
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: "#484D5266",
                letterSpacing: 1.5,
                textTransform: "uppercase",
                marginBottom: 3,
              }}
            >
              Order
            </div>
            <div
              className="font-display"
              style={{ fontSize: 28, fontWeight: 900, letterSpacing: 1 }}
            >
              {order.code}
            </div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: "#484D5266",
                letterSpacing: 1.5,
                textTransform: "uppercase",
                marginBottom: 3,
              }}
            >
              Pickup
            </div>
            <div
              className="font-display"
              style={{ fontSize: 22, fontWeight: 900, color: "#2F7D4F" }}
            >
              {formatPickup(order.pickup_at)}
            </div>
          </div>
        </div>

        {/* Items */}
        <div
          style={{
            borderTop: "1.5px solid #484D5215",
            paddingTop: 16,
            display: "grid",
            gap: 9,
          }}
        >
          {items.map((item, i) => (
            <div
              key={i}
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontSize: 15,
              }}
            >
              <span>
                <strong>{item.quantity}×</strong> {item.pizza_name}
              </span>
              <span style={{ fontWeight: 700 }}>
                {fmt(item.unit_price_cents * item.quantity)}
              </span>
            </div>
          ))}
        </div>

        {/* Totals */}
        <div
          style={{
            borderTop: "1.5px solid #484D5215",
            marginTop: 16,
            paddingTop: 14,
            display: "grid",
            gap: 6,
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              fontSize: 14,
              color: "#484D52aa",
            }}
          >
            <span>Subtotal</span>
            <span>{fmt(order.subtotal_cents)}</span>
          </div>
          {order.tip_cents > 0 && (
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontSize: 14,
                color: "#484D52aa",
              }}
            >
              <span>Tip</span>
              <span>{fmt(order.tip_cents)}</span>
            </div>
          )}
          {(order.discount_cents ?? 0) > 0 && (
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontSize: 14,
                fontWeight: 700,
                color: "#256340",
              }}
            >
              <span>
                {order.referral_kind === "reward" ? "Your BOGO reward" : "Friend BOGO"}, cheaper pizza free
              </span>
              <span>−{fmt(order.discount_cents ?? 0)}</span>
            </div>
          )}
          {(order.bundle_discount_cents ?? 0) > 0 && (
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontSize: 14,
                fontWeight: 700,
                color: "#256340",
              }}
            >
              <span>{BUNDLE_LABEL}</span>
              <span>−{fmt(order.bundle_discount_cents ?? 0)}</span>
            </div>
          )}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              fontSize: 19,
              fontWeight: 900,
              paddingTop: 8,
              borderTop: "1.5px solid #484D5215",
              marginTop: 2,
              fontFamily: "var(--font-fraunces), serif",
            }}
          >
            <span>Total</span>
            <span>{fmt(order.total_cents)}</span>
          </div>
        </div>

        {/* Address */}
        <div
          style={{
            marginTop: 18,
            padding: "14px 16px",
            background: confirmed ? "#2F7D4F12" : "#484D520d",
            border: `1px solid ${confirmed ? "#2F7D4F33" : "transparent"}`,
            borderRadius: 10,
            fontSize: 14,
            color: "#484D52",
            lineHeight: 1.5,
          }}
        >
          {confirmed ? (
            <>
              <div style={{ fontWeight: 700, marginBottom: 2 }}>📍 Pickup address</div>
              <div>42852 Crossbow Ct, Ashburn, VA 20147</div>
              <div style={{ fontSize: 12, color: "#484D5299", marginTop: 6 }}>
                Also in your confirmation email — Order {order.code}
              </div>
            </>
          ) : (
            <span style={{ color: "#484D5299" }}>
              📍 Pickup address will appear here once your payment confirms.
            </span>
          )}
        </div>
      </div>

      {/* ── Referral BOGO: share your code ── */}
      {confirmed && referralCode && (
        <div
          style={{
            marginTop: 20,
            padding: "20px",
            background: "#3A3E43",
            border: "1px solid #F8EAD514",
            borderRadius: 16,
            textAlign: "center",
          }}
        >
          <div
            style={{
              fontSize: 12,
              letterSpacing: 1.5,
              textTransform: "uppercase",
              fontWeight: 700,
              color: "#E8C24A",
            }}
          >
            Give a friend a free pizza
          </div>
          <div style={{ fontSize: 30, fontWeight: 900, letterSpacing: 2, marginTop: 8 }}>
            {referralCode}
          </div>
          <p style={{ fontSize: 14, color: "#F8EAD5cc", lineHeight: 1.5, margin: "8px 0 14px" }}>
            On a friend&apos;s first order of two pizzas, the cheaper one is free. When they pick up,
            you get the same deal on your next order.
          </p>
          <button
            type="button"
            className="am-btn"
            onClick={() => {
              navigator.clipboard
                ?.writeText(referralCode)
                .then(() => setCodeCopied(true))
                .catch(() => {});
            }}
            style={{
              background: "#2F7D4F",
              color: "#F8EAD5",
              padding: "12px 28px",
              borderRadius: 12,
              fontSize: 15,
            }}
          >
            {codeCopied ? "Copied!" : "Copy code"}
          </button>

          {/* Share buttons. Each link carries the code and the channel (?via=) */}
          {(() => {
            const share = referralShareMessages(referralCode, order.customer_name);
            return (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                  gap: 8,
                  marginTop: 14,
                }}
              >
                <a
                  href={`sms:?&body=${encodeURIComponent(share.text)}`}
                  className="am-btn"
                  style={shareButtonStyle}
                >
                  <ShareIcon d="M4 5h16v11H9l-5 4z" />
                  Text
                </a>
                <a
                  href={`mailto:?subject=${encodeURIComponent(share.emailSubject)}&body=${encodeURIComponent(share.emailBody)}`}
                  className="am-btn"
                  style={shareButtonStyle}
                >
                  <ShareIcon d="M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM3 7l9 6 9-6" />
                  Email
                </a>
                <button
                  type="button"
                  className="am-btn"
                  onClick={() => {
                    navigator.clipboard
                      ?.writeText(share.link)
                      .then(() => {
                        setLinkCopied(true);
                        setTimeout(() => setLinkCopied(false), 1500);
                      })
                      .catch(() => {});
                  }}
                  style={shareButtonStyle}
                >
                  <ShareIcon d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
                  <span aria-live="polite">{linkCopied ? "Copied" : "Copy link"}</span>
                </button>
              </div>
            );
          })()}
        </div>
      )}

      {/* ── Cancellation section ── */}
      {confirmed && (
        <>
          {canCancel ? (
            <div
              style={{
                marginTop: 20,
                padding: "16px 20px",
                background: "#3A3E43",
                border: "1px solid #F8EAD514",
                borderRadius: 14,
                textAlign: "left",
              }}
            >
              {cancelStage === "confirm" ? (
                /* Confirm step */
                <div>
                  <p style={{ fontSize: 14, color: "#F8EAD5cc", margin: "0 0 14px" }}>
                    Cancel and get a full refund of{" "}
                    <strong style={{ color: "#F8EAD5" }}>{fmt(order.total_cents)}</strong>?
                    You won't be able to undo this.
                  </p>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button
                      onClick={handleCancel}
                      style={{
                        flex: 1,
                        background: "#60403F",
                        border: "none",
                        color: "#F8EAD5",
                        borderRadius: 9,
                        padding: "10px",
                        fontSize: 14,
                        fontWeight: 700,
                        cursor: "pointer",
                        fontFamily: "var(--font-archivo), sans-serif",
                      }}
                    >
                      Yes, cancel my order
                    </button>
                    <button
                      onClick={() => setCancelStage("idle")}
                      style={{
                        flex: 1,
                        background: "transparent",
                        border: "1px solid #F8EAD520",
                        color: "#F8EAD566",
                        borderRadius: 9,
                        padding: "10px",
                        fontSize: 14,
                        cursor: "pointer",
                        fontFamily: "var(--font-archivo), sans-serif",
                      }}
                    >
                      Keep it
                    </button>
                  </div>
                </div>
              ) : cancelStage === "cancelling" ? (
                <p style={{ fontSize: 14, color: "#F8EAD555", margin: 0, textAlign: "center" }}>
                  Cancelling…
                </p>
              ) : (
                /* Idle step */
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: "#F8EAD5cc" }}>
                      Changed your mind?
                    </div>
                    <div style={{ fontSize: 12, color: "#F8EAD544", marginTop: 2 }}>
                      {(() => {
                        const { text, urgent } = fmtWindow(order.cancellable_until, windowSecs);
                        return urgent
                          ? <>Closes in <span style={{ color: "#C9A227", fontWeight: 700 }}>{text}</span></>
                          : <>Cancel before <span style={{ color: "#F8EAD577", fontWeight: 700 }}>{text}</span></>;
                      })()}
                    </div>
                    {cancelStage === "error" && (
                      <div style={{ fontSize: 12, color: "#60403F", marginTop: 4 }}>
                        {cancelError}
                      </div>
                    )}
                  </div>
                  <button
                    onClick={() => setCancelStage("confirm")}
                    style={{
                      background: "#60403F",
                      border: "none",
                      color: "#F8EAD5",
                      borderRadius: 9,
                      padding: "9px 16px",
                      fontSize: 13,
                      fontWeight: 700,
                      cursor: "pointer",
                      fontFamily: "var(--font-archivo), sans-serif",
                      flexShrink: 0,
                    }}
                  >
                    Cancel order
                  </button>
                </div>
              )}
            </div>
          ) : (
            /* Window closed — show nothing (order is cooking) */
            null
          )}
        </>
      )}

      <a
        href="/"
        style={{
          display: "inline-block",
          marginTop: 28,
          color: "#F8EAD566",
          textDecoration: "none",
          fontSize: 14,
        }}
      >
        ← Back to home
      </a>
    </div>
  );
}
