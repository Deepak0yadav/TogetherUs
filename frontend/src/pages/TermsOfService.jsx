import LegalPageLayout from "../components/LegalPageLayout";

const TERMS_SECTIONS = [
  {
    id: "acceptance-of-terms",
    title: "Acceptance of Terms",
    paragraphs: [
      "By creating an account, accessing TogetherUs, or participating in its rooms, events, or community features, you agree to these Terms of Service.",
      "If you do not agree with these terms, you should not use the platform.",
    ],
  },
  {
    id: "eligibility",
    title: "Eligibility",
    paragraphs: [
      "You may use TogetherUs only if you are legally able to enter into these terms and comply with applicable laws in your location.",
      "If certain areas of the platform are intended for adults or age-limited participation, you are responsible for using those areas only when eligible to do so.",
    ],
  },
  {
    id: "user-accounts",
    title: "User Accounts",
    paragraphs: [
      "You are responsible for keeping your account credentials secure and for all activity that occurs through your account. Information you provide should be accurate and reasonably current.",
      "You must not impersonate another person, create misleading accounts, or use TogetherUs in a way that undermines trust or safety.",
    ],
  },
  {
    id: "platform-rules",
    title: "Platform Rules",
    paragraphs: [
      "TogetherUs is intended to support respectful, safe, and welcoming interaction. Users should treat other people with consideration in private rooms, public spaces, matching flows, and events.",
      "You agree to follow any platform guidelines, event instructions, moderation standards, and feature-specific rules that are presented inside the product.",
    ],
  },
  {
    id: "event-participation-guidelines",
    title: "Event Participation Guidelines",
    paragraphs: [
      "Events may have limited capacity, timed participation windows, waitlists, moderation controls, or additional conduct expectations depending on the format.",
      "We may adjust event structure, eligibility, access, or scheduling to keep experiences fair, safe, and technically stable for participants.",
    ],
  },
  {
    id: "matching-interaction-disclaimer",
    title: "Matching / Interaction Disclaimer",
    paragraphs: [
      "TogetherUs may provide tools that help users discover, match with, or interact with other people. We do not guarantee compatibility, chemistry, continued availability, or the behavior of any user you meet through the platform.",
      "You are responsible for using your own judgment in every interaction and for disengaging when a conversation, match, or event no longer feels safe or appropriate.",
    ],
  },
  {
    id: "prohibited-conduct",
    title: "Prohibited Conduct",
    paragraphs: [
      "You may not use TogetherUs to harass, threaten, impersonate, exploit, stalk, spam, scrape, reverse engineer, distribute malware, bypass safeguards, or violate the rights of other users or the platform.",
      "You also may not post unlawful, abusive, deceptive, sexually exploitative, or rights-infringing content, or interfere with product integrity and moderation systems.",
    ],
  },
  {
    id: "account-suspension-termination",
    title: "Account Suspension / Termination",
    paragraphs: [
      "We may suspend, restrict, or terminate access to TogetherUs when we reasonably believe an account has violated these terms, created safety risks, abused the service, or caused technical or legal harm.",
      "We may also remove or limit features, content, rooms, or event access when necessary for moderation, maintenance, or platform integrity.",
    ],
  },
  {
    id: "limitation-of-liability",
    title: "Limitation of Liability",
    paragraphs: [
      "TogetherUs is provided on an as-available basis. To the maximum extent permitted by applicable law, we disclaim warranties that the service will always be uninterrupted, error-free, or suitable for every purpose.",
      "We are not responsible for indirect, incidental, special, consequential, or punitive damages arising from your use of the platform, your interactions with other users, or temporary outages and feature changes.",
    ],
  },
  {
    id: "changes-to-terms",
    title: "Changes to Terms",
    paragraphs: [
      "We may update these terms as the product evolves, new features launch, legal obligations change, or moderation needs develop.",
      "When the terms change, we may revise the date on this page and provide additional notice when appropriate.",
    ],
  },
  {
    id: "contact-information",
    title: "Contact Information",
    paragraphs: [
      "If you have questions about these Terms of Service, please contact TogetherUs through the official website, support email, or public brand channels.",
      "Website: togetherus.in. Support email: togetherus.support@email.com. Official social links are also available through the TogetherUs About page and footer navigation.",
    ],
  },
];

export default function TermsOfService() {
  return (
    <LegalPageLayout
      pageLabel="Terms of Service"
      title="Ground rules for using TogetherUs"
      subtitle="These terms cover access to the platform, user responsibilities, community expectations, event participation, and how TogetherUs may protect the service."
      lastUpdated="April 26, 2026"
      intro="TogetherUs is built for connection, shared presence, and playful experiences across private and public spaces. These terms explain the expectations that help keep that experience safe, fair, and dependable."
      sections={TERMS_SECTIONS}
    />
  );
}

