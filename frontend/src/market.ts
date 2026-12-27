export const periods = ["1D", "1W", "1M", "3M", "6M", "YTD", "1Y"] as const;
export type Period = (typeof periods)[number];
export type Bar = [
  time: number,
  open: number,
  high: number,
  low: number,
  close: number,
  volume: number | null,
];
export type Quote = {
  symbol: string;
  name: string;
  exchange: string;
  kind: "Index" | "ETF" | "Equity";
  latest: Bar;
  previous: number;
  spark: number[];
};
export type Preferences = {
  symbol: string;
  watchlist: string[];
  style: "area" | "candles";
  period: Period;
  volume: boolean;
  average: boolean;
  initials: string;
  completed: string[];
};
export type Workspace = {
  market: {
    instruments: Quote[];
    as_of: string;
    source: string;
    quality: "synthetic";
    session: string;
  };
  preferences: Preferences;
};
export type Update = (change: Partial<Preferences>) => void;
export const number = (n: number) =>
  n.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
export const signed = (n: number) => (n > 0 ? "+" : "") + number(n);
export const change = (q: Quote) => q.latest[4] - q.previous;
export const percent = (q: Quote) => (change(q) / q.previous) * 100;
export const direction = (q: Quote) =>
  change(q) > 0 ? "up" : change(q) < 0 ? "down" : "flat";
export const vol = (n: number | null) =>
  n == null ? "—" : n >= 1e6 ? number(n / 1e6) + "M" : number(n / 1000) + "K";
export const dateET = (time: number, options: Intl.DateTimeFormatOptions) =>
  new Date(time * 1000).toLocaleString("en-US", {
    timeZone: "America/New_York",
    ...options,
  });

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch("/api/" + path, init);
  if (!response.ok) throw Error("API error " + response.status);
  return response.json();
}
