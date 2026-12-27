import type { Quote } from "./market";
export type Feed = "demo" | "alpaca";
export type Side = "call" | "put";
export const greekNames = ["delta", "gamma", "theta", "vega", "rho"] as const;
export type Greek = (typeof greekNames)[number];
export type Greeks = Record<Greek, number>;
export type Contract = {
  side: Side;
  strike: number;
  expiry: string;
  bid: number | null;
  ask: number | null;
  last: number | null;
  mid: number | null;
  volume: number | null;
  oi: number | null;
  iv: number | null;
  greeks: Greeks | null;
  issue: string | null;
  trade_time: string | null;
  quote_time: string | null;
};
export type Row = {
  strike: number;
  call: Contract | null;
  put: Contract | null;
};
export type Chain = {
  spot: number;
  spot_time: string;
  as_of: string;
  source: Feed;
  expiry: string;
  expiries: string[];
  days: number;
  rows: Row[];
  rate: number;
  dividend: number;
  notes: string[];
};
export type Transfer = { symbol: string; chain: Chain; contract: Contract };
export type Context = { q: Quote; search: () => void; feed: Feed };
export const fmt = (n: number | null | undefined, d = 2) =>
  n == null
    ? "—"
    : n.toLocaleString("en-US", {
        minimumFractionDigits: d,
        maximumFractionDigits: d,
      });
export const pct = (n: number | null | undefined) =>
  n == null ? "—" : fmt(n * 100) + "%";
export const date = (s: string) =>
  new Date(s + "T12:00Z").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
export const et = (s: string | null) =>
  s
    ? new Date(s).toLocaleString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        timeZone: "America/New_York",
      }) + " ET"
    : "Unavailable";
export const descriptions = {
  delta: "Approximate price change in dollars for a $1 rise in the underlying.",
  gamma: "Change in delta for a $1 rise in the underlying.",
  theta: "Approximate dollar change as one calendar day passes.",
  vega: "Dollar change for a 1 percentage point rise in volatility.",
  rho: "Dollar change for a 1 percentage point rise in the rate.",
};
