import Link from 'next/link';
export default function ForbiddenPage() {
    return <main className="grid min-h-screen place-items-center px-6 text-center"><div>
    <p className="brand text-sm font-semibold">403 · FORBIDDEN</p>
    <h1 className="mt-4 text-4xl font-bold">This area is for admins</h1>
    <p className="muted mt-3">Your account doesn’t have permission to view this page.</p>
    <Link className="button-primary mt-7 inline-block rounded-xl px-5 py-3" href="/dashboard">Back to your dashboard</Link>
    </div>
    </main>
}
