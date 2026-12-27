type PhotoCompareProps = {
  checkoutPhotos: string[];
  returnPhotos: string[];
};

export function PhotoCompare({ checkoutPhotos, returnPhotos }: PhotoCompareProps) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <PhotoColumn label="Check-out photos" photos={checkoutPhotos} />
      <PhotoColumn label="Return photos" photos={returnPhotos} />
    </div>
  );
}

function PhotoColumn({ label, photos }: { label: string; photos: string[] }) {
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold">{label}</h3>
      {photos.length === 0 ? (
        <p className="rounded-lg bg-slate-100 p-3 text-sm text-slate-600">No photos available.</p>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {photos.map((photo) => (
            <img alt={`${label} for booking`} className="h-36 w-full rounded-2xl object-cover" key={photo} src={photo} />
          ))}
        </div>
      )}
    </section>
  );
}
