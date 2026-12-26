import type { Metadata } from 'next';
import { Barlow_Condensed, Plus_Jakarta_Sans, JetBrains_Mono, Noto_Sans_JP } from 'next/font/google';
import './globals.css';

const barlowCondensed = Barlow_Condensed({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-display',
  display: 'swap',
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-mono',
  display: 'swap',
});

const notoSansJp = Noto_Sans_JP({
  subsets: ['latin'],
  weight: ['700', '900'],
  variable: '--font-jp',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'HARRI — Personal Digital Archive',
  description:
    'A personal 3D optical disc archive with an instanced broken-mirror shard cursor field, smoked-glass jewel cases, spinning iridescent discs, and dual Asuka Red / Rei Blue themes.',
  openGraph: {
    title: 'HARRI — Personal Digital Archive',
    description:
      'A personal digital archive of creation: engineering, software, hardware, art, and experiments.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'HARRI — Personal Digital Archive',
    description:
      'A personal digital archive of creation: engineering, software, hardware, art, and experiments.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      data-theme="asuka"
      className={`${barlowCondensed.variable} ${plusJakartaSans.variable} ${jetbrainsMono.variable} ${notoSansJp.variable}`}
    >
      <body className="antialiased selection:bg-[var(--accent)] selection:text-black" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
