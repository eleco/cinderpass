import { pageMetadata } from '@/lib/metadata';
import { LandingPage } from '@/components/LandingPage';

export const metadata = pageMetadata({
  title: 'Share a Door Code or Lockbox Code Securely',
  description:
    'Send a guest, cleaner or contractor your door, lockbox or gate code as a link that works once, then disappears. Free, no account or app for either of you.',
  path: '/share-door-code',
});

export default function ShareDoorCodePage() {
  return (
    <LandingPage
      slug="share-door-code"
      subtitle="For hosts, landlords and anyone with a keypad"
      title="Send a door code that doesn't stay in their texts."
      intro="A door or lockbox code sent by text or email stays in that conversation for years: on their phone, in cloud backups, and in front of anyone who borrows the phone. With Cinderpass you send a link instead. Your guest opens it once, notes the code, and the message is deleted."
      ctaLabel="Send a door code"
      bottomLine="Checking in a guest tonight? Send the code in under a minute."
      form={{ heading: 'Send a door code', text: 'The door code is \nLockbox code: ', title: 'Door code' }}
      features={[
        {
          title: 'Works once, then gone',
          body: 'The code can be read one time. After that the link shows "already opened", so a forwarded or leaked link reveals nothing.',
        },
        {
          title: 'Nothing to install',
          body: 'Guests open the link in any browser. Neither of you needs an account or an app.',
        },
        {
          title: 'You know if someone else got there first',
          body: 'If your guest opens the link and it says it was already opened, someone else read it. Change the code.',
        },
        {
          title: 'Sent to the wrong person?',
          body: 'Delete the message from the page where you made it. As long as nobody has opened it, the link stops working straight away.',
        },
        {
          title: 'Expires on its own',
          body: 'Choose 1 hour, 1 day or 7 days. If nobody opens it in time, it is deleted.',
        },
        {
          title: 'We cannot read it either',
          body: 'The code is encrypted in your browser, and the key is in the part of the link that never reaches our server.',
        },
      ]}
      faqs={[
        {
          q: 'How do I send an Airbnb or holiday-rental guest the door code?',
          a: 'Type the code above, create the link, and paste it into your booking platform message or a text to the guest, ideally on the day of arrival. Ask them to save the code on their phone when they open it, because the link only works once.',
        },
        {
          q: 'Why not just text the code?',
          a: 'A text stays in both phones, in cloud backups and in any group chat it gets forwarded to. A one-time link leaves only a dead link behind once your guest has read it.',
        },
        {
          q: 'What if my guest opens the link and forgets the code?',
          a: 'Send them a new link. Each link works once by design, so it is worth telling guests to note the code before closing the page.',
        },
        {
          q: 'Can I send the same code to several people?',
          a: 'Create one link per person. A link stops working after its first opening, so a shared link would only work for whoever opened it first.',
        },
        {
          q: 'Should I still change my door code between guests?',
          a: 'Yes. A one-time link protects the message, but a guest who has the code still knows it after they leave. Changing the code between stays is the only way to stop past guests getting in.',
        },
        {
          q: 'Is Cinderpass free?',
          a: 'Yes. There is no account to create and no paid plan. The code is open source.',
        },
      ]}
    />
  );
}
