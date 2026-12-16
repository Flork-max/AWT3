import type { Metadata } from 'next';
import { Providers } from './providers';
import './globals.css';
export const metadata: Metadata = { title: 'DeskFlow — Support, in flow', description: 'A calm, clear workspace for every customer conversation.' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><Providers><div className="min-h-screen">{children}</div></Providers></body></html>;
}
