import { pageMetadata } from '@/lib/metadata';
import { LandingPage } from '@/components/LandingPage';

export const metadata = pageMetadata({
  title: 'Share a Wi-Fi Password Securely with Guests',
  description:
    'Send your Wi-Fi name and password to guests, a babysitter or visitors as a link that works once. No app, no account, nothing left in their chat history.',
  path: '/share-wifi-password',
});

export default function ShareWifiPasswordPage() {
  return (
    <LandingPage
      slug="share-wifi-password"
      subtitle="For homes, rentals and small offices"
      title="Give guests the Wi-Fi password without leaving it lying around."
      intro="Writing the Wi-Fi password on a card or in a group chat means it is still there long after your guests have gone. Send it as a Cinderpass link: they open it once, connect, and the message is deleted."
      ctaLabel="Send a Wi-Fi password"
      bottomLine="Guests arriving soon? Send the Wi-Fi details before they ask."
      form={{ heading: 'Send your Wi-Fi details', text: 'Wi-Fi name: \nPassword: ', title: 'Wi-Fi' }}
      features={[
        {
          title: 'Works once, then gone',
          body: 'The link opens one time. After that it shows "already opened", so it is useless if it gets forwarded.',
        },
        {
          title: 'Easy to copy',
          body: 'Your guest taps "Copy message" and pastes the password straight into their Wi-Fi settings.',
        },
        {
          title: 'Nothing to install',
          body: 'Works in any phone browser. Neither of you needs an account or an app.',
        },
        {
          title: 'Encrypted before it leaves your phone',
          body: 'The password is encrypted in your browser. The key is in the part of the link our server never sees.',
        },
        {
          title: 'Expires on its own',
          body: 'Choose 1 hour, 1 day or 7 days. Unopened links are deleted when time runs out.',
        },
        {
          title: 'Change your mind?',
          body: 'Delete the message before it is opened, from the page where you created it.',
        },
      ]}
      faqs={[
        {
          q: 'What is the safest way to share a Wi-Fi password with guests?',
          a: 'For most homes, a guest network with its own password is the safest setup, because guests never get onto the network your own devices use. Then share that guest password with a one-time link, so it is not left in chats, emails or on a card by the router.',
        },
        {
          q: 'Why not put a printed QR code on the wall?',
          a: 'A printed Wi-Fi QR code stays valid forever for anyone who photographs it. Cinderpass gives you both: a built-in QR code on your screen that works once for someone in the room, and a link you can send to guests or a babysitter before they arrive.',
        },
        {
          q: 'What happens after my guest opens the link?',
          a: 'They see the Wi-Fi name and password once and can copy them. The encrypted message is deleted from our database at that moment, and the link shows "already opened" from then on.',
        },
        {
          q: 'Can I send it to several guests at once?',
          a: 'Make one link per guest. Each link works one time only.',
        },
        {
          q: 'Is it free?',
          a: 'Yes. No account to create and no paid plan. Cinderpass is open source.',
        },
      ]}
    />
  );
}
