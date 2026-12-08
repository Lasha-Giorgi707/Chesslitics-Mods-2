export function Toast({ toast }: { toast: { id: number; text: string } | null }) {
  if (!toast) return null;
  return (
    <div key={toast.id} className="toast" role="status">
      {toast.text}
    </div>
  );
}

export function Confirm({ text, yes, onYes, onNo }: { text: string; yes: string; onYes: () => void; onNo: () => void }) {
  return (
    <div className="confirm-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onNo()}>
      <div className="confirm" role="alertdialog" aria-label={text}>
        <p>{text}</p>
        <div className="confirm-actions">
          <button className="btn confirm-btn" onClick={onNo}>
            Cancel
          </button>
          <button className="btn btn-red confirm-btn" onClick={onYes} autoFocus>
            {yes}
          </button>
        </div>
      </div>
    </div>
  );
}
