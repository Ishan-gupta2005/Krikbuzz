export function OfflineBanner({ lastBallAt }: { lastBallAt: string | undefined }) {
  const time = lastBallAt && new Date(lastBallAt).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' });
  return (
    <p role="status" className="bg-lamp px-4 py-2 text-sm font-semibold text-night lg:rounded-lg">
      No connection. {time && `Score last updated ${time}.`}
    </p>
  );
}
