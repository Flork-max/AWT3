import Link from 'next/link';
import { ArrowRight, Layers3 } from 'lucide-react';

export default function HomePage() {
  return (
    <main className="min-h-screen">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-6 py-6">
        <Link href="/" className="flex items-center gap-2 text-xl font-bold">
          <span className="grid size-9 place-items-center rounded-xl bg-[#5b5ce2] text-white"><Layers3 size={19} /></span>
          deskflow
        </Link>
        <nav className="flex items-center gap-6 text-sm">
          <Link className="muted" href="/pricing">Pricing</Link>
          <Link className="muted" href="/login">Sign in</Link>
          <Link className="button-primary rounded-xl px-4 py-2.5 font-semibold" href="/register">Create workspace</Link>
        </nav>
      </header>
      <section className="mx-auto flex min-h-[70vh] max-w-7xl items-center px-6 py-20">
        <div className="max-w-2xl">
          <h1 className="text-5xl font-bold leading-tight tracking-tight sm:text-6xl">Customer support, organized.</h1>
          <p className="muted mt-6 max-w-xl text-lg leading-8">Manage customer requests and team responses in one workspace.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/register" className="button-primary rounded-xl px-5 py-3 font-semibold">Create workspace <ArrowRight className="ml-2 inline" size={17} /></Link>
            <Link href="/login" className="surface rounded-xl px-5 py-3 font-semibold">Sign in</Link>
          </div>
        </div>
      </section>
    </main>
  );
}
