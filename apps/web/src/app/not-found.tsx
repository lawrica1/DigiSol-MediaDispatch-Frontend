import Link from 'next/link';

// Requests outside a locale (rare: the proxy adds one) fall back to a plain page.
export default function RootNotFound() {
  return (
    <html lang="en">
      <body style={{ fontFamily: 'system-ui', padding: 40 }}>
        <h1>Page not found</h1>
        <Link href="/en/dashboard">Go to MediaDispatch</Link>
      </body>
    </html>
  );
}
