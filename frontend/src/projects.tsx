import { useEffect, useState } from "react";
import { Dialog } from "./Dialog";
import { Trash2, FolderOpen } from "lucide-react";

export type Summary = {
  id: number;
  revision: number;
  name: string;
  updated: string;
};
export type Saved<T> = Summary & { payload: T };
export const usd = (v: number, d = 2) =>
  (v < 0 ? "−$" : "$") +
  Math.abs(v).toLocaleString("en-US", {
    minimumFractionDigits: d,
    maximumFractionDigits: d,
  });
export const tone = (n: number) => (n < 0 ? "down" : n > 0 ? "up" : "");
export const failure = (e: unknown) =>
  e instanceof Error ? e.message : "Workspace unavailable";
export async function api<T>(
  path: string,
  payload?: unknown,
  method = payload ? "POST" : "GET",
): Promise<T> {
  const r = await fetch("/api/" + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: payload ? JSON.stringify(payload) : undefined,
  });
  const body = await r.json();
  if (!r.ok) {
    const reason = body.detail;
    throw Error(
      typeof reason === "string"
        ? reason
        : Array.isArray(reason)
          ? reason
              .map((e) => e.loc.slice(1).join(" ") + " " + e.msg)
              .join(" · ")
          : "Request failed.",
    );
  }
  return body;
}

export function SaveDialog({
  name,
  title,
  save,
  close,
}: {
  name: string;
  title: string;
  save: (name: string) => Promise<void>;
  close: () => void;
}) {
  const [value, set] = useState(name);
  const [busy, wait] = useState(false);
  const [message, warn] = useState("");
  return (
    <Dialog
      title={title}
      close={() => {
        if (!busy) close();
      }}
    >
      <form
        className="body project-form"
        onSubmit={async (e) => {
          e.preventDefault();
          wait(true);
          try {
            await save(value.trim());
            close();
          } catch (err) {
            warn(failure(err));
            wait(false);
          }
        }}
      >
        <label>
          Name
          <input
            required
            maxLength={64}
            value={value}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        {message && <p className="caution">{message}</p>}
        <button disabled={busy || !value.trim()} className="primary">
          {busy ? "Saving…" : "Save locally"}
        </button>
      </form>
    </Dialog>
  );
}

export function Library<T>({
  kind,
  select,
  deleted,
  close,
}: {
  kind: "portfolio" | "research";
  select: (s: Saved<T>) => void;
  deleted?: (id: number) => void;
  close: () => void;
}) {
  const [list, set] = useState<Summary[]>();
  const [message, warn] = useState("");
  const [confirm, ask] = useState<number>();
  const base = "projects/" + kind;
  useEffect(() => {
    api<Summary[]>(base)
      .then(set)
      .catch((e) => warn(failure(e)));
  }, [base]);
  return (
    <Dialog
      title={kind === "portfolio" ? "Saved portfolios" : "Saved experiments"}
      close={close}
    >
      <div className="body library">
        {message && <p className="caution">{message}</p>}
        {!message && !list && "Loading…"}
        {list?.length === 0 && (
          <p>
            No saved {kind === "portfolio" ? "portfolios" : "experiments"} yet.
          </p>
        )}
        {list?.map((s) => (
          <div key={s.id} className="file-row">
            <button
              className="flex items-center gap-3 min-w-0"
              disabled={confirm === s.id}
              onClick={async () => {
                try {
                  select(await api<Saved<T>>(base + "/" + s.id));
                  close();
                } catch (e) {
                  warn(failure(e));
                }
              }}
            >
              <FolderOpen size={18} className="accent" />
              <div className="text-left min-w-0">
                <b className="truncate block">{s.name}</b>
                <small>{new Date(s.updated).toLocaleString()}</small>
              </div>
            </button>
            {confirm === s.id ? (
              <div className="flex gap-2">
                <button onClick={() => ask(undefined)}>Cancel</button>
                <button
                  className="down"
                  onClick={async () => {
                    try {
                      await api(
                        base + "/" + s.id + "?revision=" + s.revision,
                        undefined,
                        "DELETE",
                      );
                      set(list.filter((r) => r.id !== s.id));
                      deleted?.(s.id);
                    } catch (e) {
                      warn(failure(e));
                    }
                  }}
                >
                  Delete
                </button>
              </div>
            ) : (
              <button
                title={"Delete " + s.name}
                className="icon"
                onClick={() => ask(s.id)}
              >
                <Trash2 size={15} />
              </button>
            )}
          </div>
        ))}
      </div>
    </Dialog>
  );
}

export function download(name: string, content: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
