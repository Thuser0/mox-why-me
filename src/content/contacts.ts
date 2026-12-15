export const contacts = [
  {
    name: 'Telegram',
    label: '@thetheserthuserwar',
    href: 'https://t.me/thetheserthuserwar',
  },
  {
    name: 'Email',
    label: 'mishamal2013@gmail.com',
    href: 'mailto:mishamal2013@gmail.com',
  },
  {
    name: 'Портфолио',
    label: 'PDF проектов',
    href: '/portfolio.pdf',
  },
] as const;

export function contactLine(): string {
  return 'Telegram @thetheserthuserwar, mishamal2013@gmail.com, портфолио https://mox-why-me.vercel.app/portfolio.pdf';
}

export function fillContacts(text: string): string {
  return text.replaceAll('{{CONTACTS}}', contactLine());
}
