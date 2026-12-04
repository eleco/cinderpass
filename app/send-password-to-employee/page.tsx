import { pageMetadata } from '@/lib/metadata';
import { LandingPage } from '@/components/LandingPage';

export const metadata = pageMetadata({
  title: 'Send a Password to a New Employee Securely',
  description:
    'Onboarding someone? Send their first-day login as a one-time link instead of email or Slack, and ask them for details back with a request link. Free, no account.',
  path: '/send-password-to-employee',
});

export default function SendPasswordToEmployeePage() {
  return (
    <LandingPage
      slug="send-password-to-employee"
      subtitle="For managers, IT and small teams"
      title="Send a new starter their login without leaving it in email."
      intro="First-day passwords sent by email or Slack stay in inboxes, search results and backups long after they have been changed, or worse, after they haven't. Send the login as a one-time link: your new colleague reads it once, signs in, and the message is deleted."
      ctaLabel="Send a login"
      bottomLine="Someone starting on Monday? Send their login the safe way."
      form={{
        heading: 'Send a first-day login',
        text: "Username: \nTemporary password: \nYou'll be asked to choose a new password when you first sign in.",
        title: 'Your login',
      }}
      features={[
        {
          title: 'Out of email and chat',
          body: 'The password does not sit in an inbox or a Slack channel where anyone with access, or a future breach, can find it.',
        },
        {
          title: 'You can tell if it was intercepted',
          body: 'A link opens once. If your new colleague finds it already opened, someone else saw the password, so reset it.',
        },
        {
          title: 'Add an extra password',
          body: 'For admin accounts, set an extra password and tell it to them by phone. The link alone is then not enough. After 5 wrong tries, the message locks.',
        },
        {
          title: 'Ask for something back',
          body: 'Need their bank details or a personal email? Make a request link on the home page: they type it on a private page and only you can open it.',
        },
        {
          title: 'No accounts for anyone',
          body: 'Neither of you signs up for anything, which also means no new tool for IT to approve and manage.',
        },
        {
          title: 'Open source',
          body: 'Your security team can read the code, and every deployed build links to the exact commit it was built from.',
        },
      ]}
      faqs={[
        {
          q: 'How should I send a new employee their password?',
          a: 'Send a temporary password that must be changed at first sign-in, as a one-time link rather than in an email or chat message. Send the username and the link in your usual channel, and for sensitive accounts add an extra password that you give them by phone.',
        },
        {
          q: 'Is a one-time link better than a password manager?',
          a: 'If your company already uses a password manager with sharing, use that for logins people keep. A one-time link is for the gap before someone has access to it, such as the password for the password manager itself, or for people outside the company.',
        },
        {
          q: 'Can I collect information from a new starter the same way?',
          a: 'Yes. Create a request link on the home page, say what you need (for example "Bank details for payroll"), and send it to them. They type the answer on a private page, and you get a one-time link to read it.',
        },
        {
          q: 'Do we need to sign a contract or set up accounts?',
          a: 'No. Cinderpass is free and needs no account. If your policies require it, you can also run your own copy: it is open source and deploys to a free Cloudflare account.',
        },
        {
          q: 'Has Cinderpass had a security audit?',
          a: 'Not yet by an independent firm. The design is documented on the Architecture page and the full source is on GitHub, so your security team can review exactly what runs.',
        },
      ]}
    />
  );
}
