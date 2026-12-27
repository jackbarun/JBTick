import { useId } from "react";
import { direction, type Quote } from "./market";

export function Spark({ q, fill = false }: { q: Quote; fill?: boolean }) {
  const id = useId(),
    values = q.spark;
  const min = Math.min(...values),
    span = Math.max(...values) - min || 1;
  const path = values
    .map(
      (v, i) =>
        (i ? "L" : "M") +
        ((i * 120) / (values.length - 1)).toFixed(1) +
        " " +
        (38 - ((v - min) / span) * 34).toFixed(1),
    )
    .join("");
  return (
    <svg
      aria-hidden
      className={"spark " + direction(q)}
      viewBox="0 0 120 46"
      preserveAspectRatio="none"
    >
      {fill && (
        <>
          <defs>
            <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
              <stop stopColor="currentColor" stopOpacity=".28" />
              <stop offset="1" stopColor="currentColor" stopOpacity=".01" />
            </linearGradient>
          </defs>
          <path d={path + "V46H0Z"} fill={"url(#" + id + ")"} />
        </>
      )}
      <path
        d={path}
        fill="none"
        stroke="currentColor"
        strokeWidth={fill ? 1.55 : 1.3}
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

const marks: Record<string, React.ReactNode> = {
  AAPL: (
    <path
      fill="currentColor"
      d="M20.4 3c-.1 3.2-2.3 5.9-5.2 5.8-.1-2.5 2-5.3 5.2-5.8ZM26 12a6 6 0 0 0 .9 10.3C25.1 26.5 23 29 21 29c-1.8 0-2.7-1.1-5-1.1-2.1 0-3.1 1.2-4.9 1.2-2.6 0-7-6.2-7-12.2 0-5.3 3.4-8 6.9-8 2 0 3.4 1.2 5 1.2 1.4 0 3.4-1.4 5.4-1.4 1.4 0 3.6.5 4.6 3.3Z"
    />
  ),
  MSFT: (
    <>
      {["#f35325", "#81bc06", "#05a6f0", "#ffba08"].map((fill, i) => (
        <rect
          key={fill}
          x={4 + (i % 2) * 12.8}
          y={4 + Math.floor(i / 2) * 12.8}
          width="11.3"
          height="11.3"
          fill={fill}
        />
      ))}
    </>
  ),
  NVDA: (
    <path
      fill="#82cf00"
      fillRule="evenodd"
      d="M13 4h18v24H13v-3C7 24 3 20 0 15c4-5 8-7 13-7Zm0 4v3c5-1 9 1 12 4l-3 2c-3-3-5-4-9-4v3l3-1 3 4-3 2-3-1v2c5 2 10 0 14-4l2 2c-5 5-10 6-16 5v-3c-4-1-7-4-9-7 3-3 5-4 9-4v2c-2 0-4 1-6 3 2 2 4 4 6 4v-4c-1 0-2 0-2 1l2 2Z"
    />
  ),
  TSLA: (
    <path
      fill="currentColor"
      d="M1 5Q16-1 31 5l-1 2Q16 2 2 7Zm2 3q5-2 11-2l2 3 2-3q6 0 11 2l-3 4-2-2-5-1-3 22-3-22-5 1-2 2Z"
    />
  ),
  AMZN: (
    <>
      <text
        x="7"
        y="21"
        fontSize="28"
        fontFamily="Georgia"
        fontWeight="bold"
        fill="currentColor"
      >
        a
      </text>
      <path
        fill="#ffa72c"
        d="M2 22q13 7 25 0Q17 34 2 22m21-1q8-4 6 2l-3 4 1-5Z"
      />
    </>
  ),
  GOOGL: (
    <g fill="none" strokeWidth="5.4">
      <path stroke="#4285f4" d="M16 16h12q.3 6-5 10" />
      <path stroke="#34a853" d="M24 25a12 12 0 0 1-19-4" />
      <path stroke="#fbbc05" d="M5 21a12 12 0 0 1 0-10" />
      <path stroke="#ea4335" d="M5 11a12 12 0 0 1 19-4" />
    </g>
  ),
  META: (
    <path
      fill="none"
      stroke="#2980ff"
      strokeWidth="3.4"
      d="M16 15C12 9 11 7 8 8 3 9-2 25 6 25 12 25 17 8 23 8 29 8 34 25 26 25 22 25 20 20 16 15Z"
    />
  ),
  NFLX: <path fill="#f11928" d="M8 29V3h5l6 15V3h5v26l-5-1-6-15v15Z" />,
  AMD: (
    <path
      fill="currentColor"
      d="M5 4h23v23l-6-6V10H11Zm-1 24V15l6-6v13h12l-6 6Z"
    />
  ),
  PLTR: (
    <g fill="none" stroke="currentColor" strokeWidth="3.5">
      <circle cx="16" cy="12" r="8.6" />
      <path d="m5 23 11 5 11-5" />
    </g>
  ),
  AVGO: (
    <path
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      d="M0 16q6 11 11 0t10 0 11 0"
    />
  ),
};
export function Mark({ symbol }: { symbol: string }) {
  return (
    <span aria-hidden className={"mark " + symbol}>
      {marks[symbol] ? (
        <svg viewBox="0 0 32 32">{marks[symbol]}</svg>
      ) : (
        symbol.slice(0, 2)
      )}
    </span>
  );
}
