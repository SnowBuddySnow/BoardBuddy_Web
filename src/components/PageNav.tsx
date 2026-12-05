import { ChevronLeft, ChevronRight } from "lucide-react";

type PageNavProps = {
  /** Zero-based page index. */
  page: number;
  hasNext: boolean;
  disabled?: boolean;
  onChange: (page: number) => void;
  label?: string;
  className?: string;
};

const arrowClass =
  "flex h-11 w-11 items-center justify-center rounded-full text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#162660] disabled:cursor-not-allowed disabled:text-[#8792a2] disabled:hover:bg-transparent";

/** Centered previous/next arrows around the current page number. */
export default function PageNav({
  page,
  hasNext,
  disabled = false,
  onChange,
  label = "페이지 이동",
  className = "",
}: PageNavProps) {
  return (
    <nav aria-label={label} className={`flex items-center justify-center gap-2 ${className}`}>
      <button
        type="button"
        aria-label="이전 페이지"
        disabled={disabled || page === 0}
        onClick={() => onChange(page - 1)}
        className={arrowClass}
      >
        <ChevronLeft aria-hidden="true" className="h-5 w-5" />
      </button>
      <span
        aria-current="page"
        className="min-w-8 text-center text-sm font-bold tabular-nums text-[#162660]"
      >
        <span className="sr-only">현재 </span>
        {page + 1}
        <span className="sr-only">페이지</span>
      </span>
      <button
        type="button"
        aria-label="다음 페이지"
        disabled={disabled || !hasNext}
        onClick={() => onChange(page + 1)}
        className={arrowClass}
      >
        <ChevronRight aria-hidden="true" className="h-5 w-5" />
      </button>
    </nav>
  );
}
