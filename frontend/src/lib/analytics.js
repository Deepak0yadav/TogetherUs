import ReactGA from 'react-ga4';

const measurementId = import.meta.env.VITE_GA_MEASUREMENT_ID;

let isInitialized = false;

export function initializeAnalytics() {
  if (!measurementId || isInitialized) return Boolean(measurementId);
  ReactGA.initialize(measurementId);
  isInitialized = true;
  return true;
}

export function trackPageView(path) {
  if (!initializeAnalytics() || !path) return;
  ReactGA.send({ hitType: 'pageview', page: path });
}

export function trackEvent({ category, action, label, value }) {
  if (!initializeAnalytics() || !category || !action) return;
  ReactGA.event({ category, action, label, value });
}
