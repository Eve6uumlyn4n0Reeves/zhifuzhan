'use client';

export default function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="border border-red-200 bg-red-50 text-red-700 px-4 py-3 rounded">
      {message}
    </div>
  );
}

