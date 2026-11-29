import { ChevronLeft, ChevronRight } from "lucide-react";

interface PaginationProps {
  page: number;
  totalPages: number;
  onChange: (nextPage: number) => void;
}

export function Pagination({ page, totalPages, onChange }: PaginationProps) {
  if (totalPages <= 1) return null;

  const pages: (number | "...")[] = [];
  for (let i = 1; i <= totalPages; i++) {
    if (i === 1 || i === totalPages || Math.abs(i - page) <= 1) {
      pages.push(i);
    } else if (pages[pages.length - 1] !== "...") {
      pages.push("...");
    }
  }

  return (
    <nav aria-label="分页" className="flex items-center justify-center gap-3 my-2 onload-animation">
      <button
        type="button"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
        className="btn-card h-11 w-11 rounded-lg flex items-center justify-center text-(--primary) disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
        aria-label="上一页"
      >
        <ChevronLeft className="w-5 h-5" />
      </button>

      <div className="card-base h-11 px-1.5 rounded-lg flex items-center gap-1 font-bold text-sm">
        {pages.map((p, idx) =>
          p === "..." ? (
            <span key={`ellipsis-${idx}`} className="px-2 text-50 select-none">
              ...
            </span>
          ) : (
            <button
              key={p}
              type="button"
              onClick={() => onChange(p)}
              className={`h-9 min-w-[2.25rem] px-2.5 rounded-md flex items-center justify-center transition cursor-pointer ${
                p === page
                  ? "bg-(--primary) text-white"
                  : "btn-plain text-75"
              }`}
            >
              {p}
            </button>
          ),
        )}
      </div>

      <button
        type="button"
        disabled={page >= totalPages}
        onClick={() => onChange(page + 1)}
        className="btn-card h-11 w-11 rounded-lg flex items-center justify-center text-(--primary) disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
        aria-label="下一页"
      >
        <ChevronRight className="w-5 h-5" />
      </button>
    </nav>
  );
}
