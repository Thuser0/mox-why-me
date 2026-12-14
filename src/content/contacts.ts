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
    name: 'GitHub',
    label: 'Thuser0',
    href: 'https://github.com/Thuser0',
  },
] as const;

export function contactLine(): string {
  return 'Telegram @thetheserthuserwar, mishamal2013@gmail.com, GitHub Thuser0';
}

export function fillContacts(text: string): string {
  return text.replaceAll('{{CONTACTS}}', contactLine());
}
