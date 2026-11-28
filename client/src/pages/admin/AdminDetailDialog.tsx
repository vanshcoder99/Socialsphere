import { useEffect, useId, useRef } from "react";
import type { ReactNode } from "react";

export function AdminDetailDialog({ title, onClose, children }: {
    title: string;
    onClose: () => void;
    children: ReactNode;
}) {
    const dialog = useRef<HTMLDialogElement>(null);
    const titleId = useId();

    useEffect(() => {
        const element = dialog.current;
        element?.showModal();
        return () => element?.close();
    }, []);

    return (
        <dialog ref={dialog} aria-labelledby={titleId}
            onCancel={(event) => { event.preventDefault(); onClose(); }}
            className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-3xl overflow-y-auto rounded-xl border border-[#303948] bg-[#13171f] p-0 text-slate-200 backdrop:bg-black/70">
            <div className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-[#303948] bg-[#13171f] px-5 py-4">
                <h2 id={titleId} className="text-xl font-bold">{title}</h2>
                <button type="button" onClick={onClose} className="rounded-lg border border-[#303948] px-3 py-1.5 text-sm text-sky-300 hover:bg-slate-800">Close</button>
            </div>
            <div className="space-y-4 p-5">{children}</div>
        </dialog>
    );
}
