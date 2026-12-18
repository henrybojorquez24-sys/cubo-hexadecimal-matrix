import type {Metadata} from 'next';
import './globals.css'; // Global styles

export const metadata: Metadata = {
  title: 'Cubo Hexadecimal Matrix',
  description: 'Exploración dimensional de lógica binaria y hexadecimal en una matriz cúbica interactiva.',
  openGraph: {
    title: 'Cubo Hexadecimal Matrix',
    description: 'Exploración dimensional de lógica binaria y hexadecimal en una matriz cúbica interactiva.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Cubo Hexadecimal Matrix',
    description: 'Exploración dimensional de lógica binaria y hexadecimal en una matriz cúbica interactiva.',
  },
};

export default function RootLayout({children}: {children: React.ReactNode}) {
  return (
    <html lang="es">
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
