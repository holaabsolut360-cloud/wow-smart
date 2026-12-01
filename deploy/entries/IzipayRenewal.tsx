import { useEffect, useState } from "react";
import { track } from "../../src/lib/analytics";
import { IzipayCardForm } from "../../src/components/IzipayCardForm";

type Billing = "mensual" | "anual";

/** Pieza que se inserta en el Dashboard p1125e, encima del Yape, sin rehacer el panel. */
export function IzipayRenewal({
  plan,
  billing,
  businessName,
  onMessage,
}: {
  plan: string;
  billing: Billing;
  businessName: string;
  onMessage: (message: string) => void;
}) {
  const [enabled, setEnabled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    fetch("/api/izipay/config")
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => setEnabled(Boolean(data?.enabled)))
      .catch(() => setEnabled(false));
  }, []);

  if (!enabled) return null;
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mb-3 w-full py-3 rounded-xl bg-slate-900 text-white font-bold"
      >
        Pagar con tarjeta
      </button>
    );
  }

  return (
    <div className="mb-4">
      <IzipayCardForm
        plan={plan}
        billing={billing}
        businessName={businessName}
        onResult={(result) => {
          if (result.status === "Aprobado") {
            track("purchase", {
              currency: "PEN",
              value: result.amount,
              plan: result.plan,
              transaction_id: result.orderId,
            });
            onMessage(
              `¡Listo! Izipay confirmó tu pago de S/ ${Number(result.amount || 0).toFixed(2)}. Tu plan ${plan}${billing === "anual" ? " por 12 meses" : ""} ya está activo.`,
            );
          } else if (result.status === "Rechazado") {
            alert("El banco no aprobó el pago. Puedes intentar con otra tarjeta o pagar con Yape.");
            setOpen(false);
          } else {
            onMessage(
              "Recibimos la respuesta del banco. Activamos tu plan cuando Izipay confirma que el pago quedó como pagado. No hace falta subir un voucher.",
            );
          }
        }}
      />
      <p className="text-xs text-slate-500 text-center mt-3">o paga con Yape y sube tu captura</p>
    </div>
  );
}

export { IzipayRenewal as R };
