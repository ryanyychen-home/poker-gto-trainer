import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { usePhoneLayout } from '../usePhoneLayout'

export function DetailSheet({ title, open, onClose, children, footer, id }: { title: string; open: boolean; onClose: () => void; children: ReactNode; footer?: ReactNode; id?: string }) {
  const ref = useRef<HTMLDialogElement>(null)
  const heading = useId()
  useEffect(() => {
    const dialog = ref.current
    if (open && dialog && !dialog.open) dialog.showModal()
  }, [open])
  if (!open) return null
  return createPortal(<dialog id={id} ref={ref} className="detail-sheet" aria-labelledby={heading} onClose={onClose} onClick={event => { if (event.target === event.currentTarget) ref.current?.close() }}>
    <div className="sheet-surface"><header className="sheet-header"><h2 id={heading}>{title}</h2><button type="button" aria-label={`Close ${title}`} onClick={() => ref.current?.close()}><X size={18} /><span>Close</span></button></header>
      <div className="sheet-body">{children}</div>{footer && <footer className="sheet-footer">{footer}</footer>}
    </div>
  </dialog>, document.body)
}

/** Keep long explanations inline on desktop and behind an accessible sheet on phones. */
export function ResponsiveDetails({ title, label = 'Details', children, defaultOpen = false, footer, alwaysCollapsible = false }: { title: string; label?: string; children: ReactNode; defaultOpen?: boolean; footer?: ReactNode; alwaysCollapsible?: boolean }) {
  const phone = usePhoneLayout()
  const [open, setOpen] = useState(() => phone && defaultOpen)
  if (!phone && !alwaysCollapsible) return <>{children}</>
  if (!phone) return <details className="inline-details"><summary>{label}</summary><div className="inline-details-content">{children}</div></details>
  return <><button type="button" className="details-button" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>{label}</button><DetailSheet title={title} open={open} onClose={() => setOpen(false)} footer={footer}>{children}</DetailSheet></>
}
