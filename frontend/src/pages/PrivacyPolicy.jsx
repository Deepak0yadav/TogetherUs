import LegalPageLayout from "../components/LegalPageLayout";

const PRIVACY_SECTIONS = [
  {
    id: "introduction",
    title: "Introduction",
    paragraphs: [
      "TogetherUs is designed to help people connect inside shared virtual spaces, events, and private rooms. This Privacy Policy explains what information we collect, how we use it, and the choices you have when you use the platform.",
      "By accessing TogetherUs, you agree that your information may be handled as described on this page. If you do not agree, please discontinue use of the service.",
    ],
  },
  {
    id: "information-we-collect",
    title: "Information We Collect",
    paragraphs: [
      "We may collect information that you provide directly, such as account details, profile information, room preferences, event participation details, messages submitted through platform features, and support requests.",
      "We may also collect technical and usage data, including device details, browser information, session activity, approximate location signals, interaction logs, analytics events, and other information needed to keep the experience secure and functional.",
    ],
    bullets: [
      "Account details like name, email address, and login credentials",
      "Profile content, preferences, avatars, photos, and room-related settings",
      "Usage events tied to rooms, public spaces, matching flows, and events",
      "Technical data such as device type, IP-related network signals, and diagnostics",
    ],
  },
  {
    id: "how-we-use-your-data",
    title: "How We Use Your Data",
    paragraphs: [
      "We use collected information to operate the platform, authenticate users, personalize shared experiences, support room invitations, improve event participation, prevent abuse, communicate updates, and maintain service quality.",
      "We may also use information to understand which features are most useful so we can improve reliability, safety, onboarding, and future product decisions.",
    ],
    bullets: [
      "To create and maintain user accounts",
      "To support private rooms, public spaces, events, and community features",
      "To measure performance, troubleshoot issues, and improve the product",
      "To protect the platform, detect misuse, and enforce our rules",
    ],
  },
  {
    id: "data-sharing-disclosure",
    title: "Data Sharing & Disclosure",
    paragraphs: [
      "We do not sell your personal data. We may share information with service providers, infrastructure partners, analytics tools, or legal authorities when reasonably necessary to run the service, protect users, or comply with applicable law.",
      "When information is shared, we aim to limit it to what is necessary for the specific business, technical, or legal purpose involved.",
    ],
  },
  {
    id: "cookies-tracking",
    title: "Cookies & Tracking",
    paragraphs: [
      "TogetherUs may use cookies, local storage, and similar technologies to keep sessions active, remember preferences, measure performance, and improve the overall experience.",
      "Some tracking-related tools may come from third-party services that help us understand usage patterns or maintain authentication and core functionality.",
    ],
  },
  {
    id: "data-security",
    title: "Data Security",
    paragraphs: [
      "We use reasonable administrative, technical, and organizational safeguards to protect user information from unauthorized access, misuse, alteration, or loss.",
      "No platform can guarantee absolute security, so you should also use strong credentials, protect your devices, and avoid sharing account access with anyone else.",
    ],
  },
  {
    id: "user-rights",
    title: "User Rights",
    paragraphs: [
      "Depending on your location, you may have rights related to access, correction, deletion, restriction, or objection to certain uses of your information. You may also have the right to withdraw consent where processing depends on consent.",
      "If you want to request access to your information or ask about account deletion, please contact us through our official TogetherUs channels.",
    ],
  },
  {
    id: "third-party-services",
    title: "Third-Party Services",
    paragraphs: [
      "TogetherUs may rely on third-party infrastructure, analytics, authentication, storage, media, or communication providers. Those services may process data under their own privacy terms and operational practices.",
      "We encourage you to review the privacy policies of any third-party services you interact with through the platform.",
    ],
  },
  {
    id: "changes-to-policy",
    title: "Changes to Policy",
    paragraphs: [
      "We may update this Privacy Policy from time to time to reflect product changes, operational needs, legal updates, or safety improvements.",
      "When material updates are made, we may revise the date shown on this page and provide additional notice when appropriate.",
    ],
  },
  {
    id: "contact-information",
    title: "Contact Information",
    paragraphs: [
      "If you have questions about this Privacy Policy or how TogetherUs handles your information, please contact us through our official website, support email, or public TogetherUs channels.",
      "Website: togetherus.in. Support email: togetherus.support@email.com. You can also reach TogetherUs through our official Instagram, Twitter / X, or LinkedIn pages listed on the About page and product footer.",
    ],
  },
];

export default function PrivacyPolicy() {
  return (
    <LegalPageLayout
      pageLabel="Privacy Policy"
      title="How TogetherUs handles your information"
      subtitle="A readable overview of the data practices that support private rooms, public spaces, and shared experiences across the platform."
      lastUpdated="April 26, 2026"
      intro="We built TogetherUs to feel personal, safe, and welcoming. This page explains the information we collect, why we need it, and how we work to protect it while the product continues to evolve."
      sections={PRIVACY_SECTIONS}
    />
  );
}
