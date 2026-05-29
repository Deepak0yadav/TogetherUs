import { useMemo, useState } from "react";
import { Heart, X } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { PixelPanel } from "./PixelUIComponents";

const QUICK_AMOUNTS = [10, 50, 100];
const MIN_AMOUNT = 10;
const PAYEE_UPI_ID = "luckykumar0011s@okhdfcbank";
const PAYEE_NAME = "TogetherUs";

function buildUpiUri(amount) {
  return `upi://pay?pa=${PAYEE_UPI_ID}&pn=${encodeURIComponent(PAYEE_NAME)}&am=${amount}&cu=INR`;
}

export default function SupportPayment({ chatOpen = false, inline = false }) {
  const [isOpen, setIsOpen] = useState(false);
  const [amountInput, setAmountInput] = useState("10");
  const [errorMessage, setErrorMessage] = useState("");

  const parsedAmount = useMemo(() => {
    const parsed = Number.parseInt(amountInput, 10);
    return Number.isFinite(parsed) ? parsed : 0;
  }, [amountInput]);

  const safeAmount = Math.max(parsedAmount, MIN_AMOUNT);
  const upiUri = useMemo(() => buildUpiUri(safeAmount), [safeAmount]);

  const triggerSideClass = "right-[72px] sm:right-[84px]";
  const panelSideClass = "right-4 sm:right-[84px]";
  const closedDockClass = "fixed bottom-[18px] z-[40]";
  const openDockClass = "fixed bottom-28 z-[99999]";

  function selectQuickAmount(amount) {
    setAmountInput(String(amount));
    setErrorMessage("");
  }

  function handleAmountChange(event) {
    const digitsOnly = event.target.value.replace(/[^0-9]/g, "");
    setAmountInput(digitsOnly);

    if (digitsOnly === "" || Number.parseInt(digitsOnly, 10) >= MIN_AMOUNT) {
      setErrorMessage("");
    } else {
      setErrorMessage("Minimum amount is Rs 10");
    }
  }

  function openSupportPanel() {
    setIsOpen(true);
    setErrorMessage("");
  }

  function closeSupportPanel() {
    setIsOpen(false);
    setErrorMessage("");
  }

  function toggleSupportPanel() {
    if (isOpen) {
      closeSupportPanel();
    } else {
      openSupportPanel();
    }
  }

  const triggerWrapperClass = inline
    ? "relative"
    : `${closedDockClass} ${triggerSideClass}`;

  return (
    <>
      <div className={triggerWrapperClass}>
        <button
          id="hud-support"
          type="button"
          onClick={toggleSupportPanel}
          aria-label="Toggle support panel"
          className={`bg-sunny border-4 border-ink text-ink shadow-neo h-10 px-2 md:px-3 font-pixel text-[10px] uppercase cursor-pointer hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all inline-flex items-center justify-center gap-1.5 ${
            isOpen ? "active bg-action text-cloud" : ""
          }`}
          style={{
            position: "relative",
            minWidth: "40px",
          }}>
          <span className="tooltip">{isOpen ? "Close" : "Support"}</span>
          <span
            aria-hidden="true"
            style={{
              fontSize: 18,
              lineHeight: 1,
              display: "inline-flex",
              alignItems: "center",
              transform: "translateY(-2px)",
              color: isOpen ? undefined : "#ff3b30",
            }}>
            {isOpen ? <X size={18} /> : <Heart size={18} fill="currentColor" strokeWidth={0} />}
          </span>
          <span className="hidden md:inline leading-none">
            {isOpen ? "Close" : "Support Us"}
          </span>
        </button>
      </div>

      {isOpen && (
        <div
          className={`${openDockClass} ${panelSideClass} w-[calc(100vw-48px)] max-w-[244px] md:w-[260px] md:max-w-[260px] pointer-events-auto`}>
          <PixelPanel className="flex flex-col w-full !p-0 overflow-hidden">
            <div className="bg-action text-cloud border-b-4 border-ink p-3 flex justify-between items-center">
              <h3 className="font-pixel text-[12px] uppercase tracking-wide m-0">
                Support Us <Heart size={12} style={{ display: 'inline', color: "#ff3b30" }} fill="#ff3b30" strokeWidth={0} />
              </h3>
              <button
                type="button"
                onClick={closeSupportPanel}
                className="text-cloud hover:text-sunny transition-colors cursor-pointer"
                aria-label="Close support panel">
                <X size={14} />
              </button>
            </div>

            <div className="p-3 bg-cloud">
              <p className="font-sans text-[11px] text-ink mb-3 leading-snug">
                Help Togetherus grow with a quick UPI tip.
              </p>
              <p className="font-sans text-[10px] text-ink mb-2">
                Payee: {PAYEE_NAME}
              </p>

              <div className="grid grid-cols-3 gap-2 mb-3">
                {QUICK_AMOUNTS.map((amount) => (
                  <button
                    key={amount}
                    type="button"
                    onClick={() => selectQuickAmount(amount)}
                    className={`border-4 border-ink shadow-neo rounded-none font-pixel text-[9px] px-2 py-2 uppercase cursor-pointer hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all ${
                      parsedAmount === amount
                        ? "bg-action text-cloud"
                        : "bg-sunny text-ink"
                    }`}>
                    Rs {amount}
                  </button>
                ))}
              </div>

              <label
                htmlFor="support-custom-amount"
                className="font-pixel text-[8px] text-ink uppercase block mb-1">
                Custom Amount
              </label>
              <input
                id="support-custom-amount"
                type="text"
                inputMode="numeric"
                value={amountInput}
                onChange={handleAmountChange}
                placeholder="Enter amount"
                className="w-full border-4 border-ink bg-sky text-ink shadow-neo rounded-none px-2 py-2 font-sans text-sm focus:outline-none mb-2"
              />

              {errorMessage && (
                <div className="font-pixel text-[8px] text-red-600 mb-2 uppercase">
                  {errorMessage}
                </div>
              )}

              <div className="mt-3 border-4 border-ink bg-cloud shadow-neo rounded-none p-2 flex flex-col items-center gap-2">
                <QRCodeSVG
                  value={upiUri}
                  size={136}
                  includeMargin
                />
                <span className="font-pixel text-[7px] text-ink uppercase text-center leading-relaxed">
                  Scan to pay Rs {safeAmount}
                </span>
              </div>
            </div>
          </PixelPanel>
        </div>
      )}
    </>
  );
}
