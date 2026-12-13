interface LoadingSkeletonProps {
  rows?: number;
  height?: number;
  cards?: number;
}

export default function LoadingSkeleton({ rows = 3, height = 16, cards = 0 }: LoadingSkeletonProps) {
  if (cards > 0) {
    return (
      <div className="row g-3" aria-busy="true" aria-label="Loading">
        {Array.from({ length: cards }).map((_, i) => (
          <div className="col-12 col-md-6 col-xl-4" key={i}>
            <div className="card-ayuob p-3">
              <div className="skeleton mb-3" style={{ height: 18, width: '60%' }} />
              <div className="skeleton mb-2" style={{ height: 12, width: '90%' }} />
              <div className="skeleton mb-3" style={{ height: 12, width: '75%' }} />
              <div className="skeleton" style={{ height: 8, width: '100%' }} />
            </div>
          </div>
        ))}
      </div>
    );
  }
  return (
    <div aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="skeleton mb-2" style={{ height, width: i % 3 === 0 ? '85%' : i % 3 === 1 ? '95%' : '70%' }} />
      ))}
    </div>
  );
}
