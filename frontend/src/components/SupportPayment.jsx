import { useMemo, useState } from "react";
import { QRCodeSVG } from "qrcode.react";

const QUICK_AMOUNTS = [10, 50, 100];
const MIN_AMOUNT = 10;
const PAYEE_UPI_ID = "luckykumar0011s@okhdfcbank";
const PAYEE_NAME = "TogetherUs";

function detectMobileDevice() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  return /Android|iPhone|iPad|iPod|Mobile|Windows Phone/i.test(ua);
}

function buildUpiUri(amount) {
  return `upi://pay?pa=${PAYEE_UPI_ID}&pn=${encodeURIComponent(PAYEE_NAME)}&am=${amount}&cu=INR`;
}

export default function SupportPayment({ chatOpen = false }) {
  const [isOpen, setIsOpen] = useState(false);
  const [amountInput, setAmountInput] = useState("10");
  const [errorMessage, setErrorMessage] = useState("");
  const [showFallbackQr, setShowFallbackQr] = useState(false);
  const [launchingUpi, setLaunchingUpi] = useState(false);

  const isMobile = detectMobileDevice();

  const parsedAmount = useMemo(() => {
    const parsed = Number.parseInt(amountInput, 10);
    return Number.isFinite(parsed) ? parsed : 0;
  }, [amountInput]);

  const upiUri = useMemo(() => buildUpiUri(Math.max(parsedAmount, MIN_AMOUNT)), [parsedAmount]);
  const shouldShowQr = !isMobile || showFallbackQr;
  const sideClass = "right-20";
  const closedDockClass = "fixed bottom-[18px] z-[1105]";
  const openDockClass = "fixed bottom-[18px] z-[1105]";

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
    if (parsedAmount < MIN_AMOUNT) {
      setErrorMessage("Minimum amount is ₹10");
      return false;
    }
    setErrorMessage("");
    return true;
  }

  function triggerMobileUpi(upiLink) {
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

    const upiLink = buildUpiUri(parsedAmount);

    if (isMobile) {
      triggerMobileUpi(upiLink);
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

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={openSupportPanel}
        className={`${closedDockClass} ${sideClass} border-4 border-ink bg-sunny text-ink shadow-neo rounded-none px-4 py-3 font-pixel text-[10px] uppercase cursor-pointer hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all`}>
        Support Us ❤️
      </button>
    );
  }

  return (
    <div
      className={`${openDockClass} ${sideClass} w-[220px] md:w-[260px] border-4 border-ink bg-cloud shadow-neo rounded-none p-3 pointer-events-auto`}>
      <div className="flex items-center justify-between mb-2">
        <div className="font-pixel text-[10px] text-ink uppercase">
          Support Us ❤️
        </div>
        <button
          type="button"
          onClick={closeSupportPanel}
          className="w-7 h-7 border-4 border-ink bg-cloud text-ink shadow-neo rounded-none font-pixel text-[10px] leading-none cursor-pointer hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all"
          aria-label="Close support panel">
          X
        </button>
      </div>

      <p className="font-sans text-[11px] text-ink mb-3 leading-snug">
        Help Togetherus grow with a quick UPI tip.
      </p>
      {/* <p className="font-sans text-[10px] text-ink mb-2 break-all">
        UPI ID: {PAYEE_UPI_ID}
      </p> */}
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
              parsedAmount === amount ? "bg-action text-cloud" : "bg-sunny text-ink"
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
          <QRCodeSVG value={upiUri} size={164} includeMargin />
          <span className="font-pixel text-[7px] text-ink uppercase text-center leading-relaxed">
            Scan to pay ₹{Math.max(parsedAmount, MIN_AMOUNT)}
          </span>
        </div>
      )}
    </div>
  );
}
