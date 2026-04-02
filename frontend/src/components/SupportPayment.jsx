import { useMemo, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { PixelPanel } from "./PixelUIComponents";

const QUICK_AMOUNTS = [10, 50, 100];
const MIN_AMOUNT = 10;
const UPI_NOTE = (import.meta.env.VITE_SUPPORT_UPI_NOTE || "Support TogetherUs").trim();
const PAYEE_UPI_ID =
  (import.meta.env.VITE_SUPPORT_UPI_ID || "luckykumar0011s@okhdfcbank").trim();
const UPI_PAYEE_NAME =
  (import.meta.env.VITE_SUPPORT_UPI_PAYEE_NAME || "Shanidhya kumar").trim();
const WEBSITE_PAYEE_NAME =
  (import.meta.env.VITE_SUPPORT_PAYEE_LABEL || "TogetherUs").trim();

function isValidUpiId(value) {
  return /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/.test(String(value || "").trim());
}

function detectMobileDevice() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  return /Android|iPhone|iPad|iPod|Mobile|Windows Phone/i.test(ua);
}

function detectAndroidDevice() {
  if (typeof navigator === "undefined") return false;
  return /Android/i.test(navigator.userAgent || "");
}

function formatUpiAmount(amount) {
  const normalized = Number(amount);
  if (!Number.isFinite(normalized) || normalized <= 0) {
    return String(MIN_AMOUNT);
  }
  return normalized.toFixed(2);
}

function createTransactionRef() {
  return `TUS${Date.now()}`;
}

function buildUpiQuery(amount, transactionRef) {
  const params = new URLSearchParams({
    pa: PAYEE_UPI_ID,
    pn: UPI_PAYEE_NAME,
    am: formatUpiAmount(amount),
    cu: "INR",
  });

  if (UPI_NOTE) {
    params.set("tn", UPI_NOTE);
  }

  if (transactionRef) {
    params.set("tr", transactionRef);
  }

  return params.toString();
}

function buildUpiUri(amount, transactionRef) {
  return `upi://pay?${buildUpiQuery(amount, transactionRef)}`;
}

function buildAndroidIntentUri(amount, transactionRef) {
  return `intent://pay?${buildUpiQuery(amount, transactionRef)}#Intent;scheme=upi;action=android.intent.action.VIEW;end`;
}

export default function SupportPayment({ chatOpen = false }) {
  const [isOpen, setIsOpen] = useState(false);
  const [amountInput, setAmountInput] = useState("10");
  const [errorMessage, setErrorMessage] = useState("");
  const [showFallbackQr, setShowFallbackQr] = useState(false);
  const [launchingUpi, setLaunchingUpi] = useState(false);
  const [copiedUpiId, setCopiedUpiId] = useState(false);

  const isMobile = detectMobileDevice();
  const isAndroid = detectAndroidDevice();

  const parsedAmount = useMemo(() => {
    const parsed = Number.parseInt(amountInput, 10);
    return Number.isFinite(parsed) ? parsed : 0;
  }, [amountInput]);

  const upiUri = useMemo(
    () => buildUpiUri(Math.max(parsedAmount, MIN_AMOUNT)),
    [parsedAmount],
  );
  const shouldShowQr = !isMobile || showFallbackQr;
  // Sitting in the footer (bottom-18px)
  // On mobile (< 640px): right-18 (which is 72px) to clear the feedback button
  const sideClass = "right-[72px] sm:right-[84px]";
  const closedDockClass = "fixed bottom-[18px] z-[40]";
  const openDockClass = "fixed bottom-28 z-[99999]";

  function selectQuickAmount(amount) {
    setAmountInput(String(amount));
    setErrorMessage("");
    setShowFallbackQr(false);
  }

  function handleAmountChange(event) {
    const digitsOnly = event.target.value.replace(/[^0-9]/g, "");
    setAmountInput(digitsOnly);
    setErrorMessage("");
  }

  function validateAmount() {
    if (!isValidUpiId(PAYEE_UPI_ID)) {
      setErrorMessage("UPI ID is invalid. Please contact support.");
      return false;
    }
    if (parsedAmount < MIN_AMOUNT) {
      setErrorMessage("Minimum amount is ₹10");
      return false;
    }
    setErrorMessage("");
    return true;
  }

  function triggerMobileUpi(upiLink, androidIntentLink) {
    setLaunchingUpi(true);

    let appSwitched = false;
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        appSwitched = true;
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);

    try {
      window.location.href = upiLink;
    } catch {
      appSwitched = false;
    }

    if (isAndroid && androidIntentLink) {
      window.setTimeout(() => {
        if (!appSwitched && document.visibilityState === "visible") {
          window.location.href = androidIntentLink;
        }
      }, 450);
    }

    window.setTimeout(() => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      setLaunchingUpi(false);
      if (!appSwitched && document.visibilityState === "visible") {
        setErrorMessage("No UPI app found. Please scan QR instead.");
        setShowFallbackQr(true);
      }
    }, 1600);
  }

  function handleProceedPayment() {
    if (!validateAmount()) return;

    const safeAmount = Math.max(parsedAmount, MIN_AMOUNT);
    const transactionRef = createTransactionRef();
    const upiLink = buildUpiUri(safeAmount, transactionRef);
    const androidIntentLink = buildAndroidIntentUri(safeAmount, transactionRef);

    if (isMobile) {
      triggerMobileUpi(upiLink, androidIntentLink);
      return;
    }

    setShowFallbackQr(false);
  }

  function openSupportPanel() {
    setIsOpen(true);
    setErrorMessage("");
  }

  function closeSupportPanel() {
    setIsOpen(false);
    setLaunchingUpi(false);
    setErrorMessage("");
  }

  function toggleSupportPanel() {
    if (isOpen) {
      closeSupportPanel();
    } else {
      openSupportPanel();
    }
  }

  async function copyUpiId() {
    try {
      await navigator.clipboard.writeText(PAYEE_UPI_ID);
      setCopiedUpiId(true);
      window.setTimeout(() => setCopiedUpiId(false), 1400);
    } catch {
      setErrorMessage("Could not copy UPI ID. Please copy manually.");
    }
  }

  return (
    <>
      {/* Support button - persistent toggle */}
      <div className={`${closedDockClass} ${sideClass}`}>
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
            }}>
            {isOpen ? "X" : "❤️"}
          </span>
          {/* Text hidden on mobile — only icon shown */}
          <span className="hidden md:inline leading-none">
            {isOpen ? "Close" : "Support Us"}
          </span>
        </button>
      </div>

      {/* Support panel - only shows when isOpen is true */}
      {isOpen && (
        <div
          className={`${openDockClass} ${sideClass} w-[calc(100vw-32px)] max-w-[260px] md:w-[260px] pointer-events-auto`}>
      <PixelPanel className="flex flex-col w-full !p-0 overflow-hidden">
        <div className="bg-action text-cloud border-b-4 border-ink p-3 flex justify-between items-center">
          <h3 className="font-pixel text-[12px] uppercase tracking-wide m-0">
            Support Us ❤️
          </h3>
          <button
            type="button"
            onClick={closeSupportPanel}
            className="text-cloud hover:text-sunny transition-colors cursor-pointer"
            aria-label="Close support panel">
            X
          </button>
        </div>

        <div className="p-3 bg-cloud">
          <p className="font-sans text-[11px] text-ink mb-3 leading-snug">
            Help Togetherus grow with a quick UPI tip.
          </p>
          <p className="font-sans text-[10px] text-ink mb-1 break-all">
            UPI ID: {PAYEE_UPI_ID}
          </p>
          <button
            type="button"
            onClick={copyUpiId}
            className="mb-2 border-2 border-ink bg-sunny text-ink shadow-neo rounded-none px-2 py-1 font-pixel text-[8px] uppercase cursor-pointer hover:-translate-y-0.5 active:translate-y-0.5 active:translate-x-0.5 active:shadow-none transition-all">
            {copiedUpiId ? "UPI ID Copied" : "Copy UPI ID"}
          </button>
          <p className="font-sans text-[10px] text-ink mb-2">
            Payee: {WEBSITE_PAYEE_NAME}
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
                ₹{amount}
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

          {isMobile && (
            <button
              type="button"
              onClick={handleProceedPayment}
              disabled={launchingUpi}
              className="w-full border-4 border-ink bg-action text-cloud shadow-neo rounded-none px-3 py-2 font-pixel text-[9px] uppercase cursor-pointer hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all disabled:opacity-60 disabled:cursor-not-allowed disabled:transform-none disabled:shadow-neo">
              {launchingUpi ? "Opening UPI..." : "Pay via UPI"}
            </button>
          )}

          {shouldShowQr && (
            <div className="mt-3 border-4 border-ink bg-cloud shadow-neo rounded-none p-2 flex flex-col items-center gap-2">
              <QRCodeSVG
                value={upiUri}
                size={164}
                includeMargin
              />
              <span className="font-pixel text-[7px] text-ink uppercase text-center leading-relaxed">
                Scan to pay ₹{Math.max(parsedAmount, MIN_AMOUNT)}
              </span>
            </div>
          )}
        </div>
      </PixelPanel>
        </div>
      )}
    </>
  );
}
