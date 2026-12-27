import { useRef, useEffect } from "react";
import { X } from "lucide-react";
export function Dialog({
  close,
  title,
  children,
}: {
  close: () => void;
  title: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    d.querySelector("input")?.focus();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="dialog-content">
        <div className="panel-heading">
          <h2>{title}</h2>
          <button className="icon" onClick={close} title="Close">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
