"use client"

import { useId, useRef } from "react"
import { Paperclip } from "lucide-react"
import { Button } from "@/components/ui/button"

interface CompactFilePickerProps {
  accept?: string
  multiple?: boolean
  disabled?: boolean
  label: string
  selectedText?: string
  onFiles: (files: File[]) => void
}

/** Compact, accessible file picker used consistently across CHM-SFD forms. */
export function CompactFilePicker({
  accept,
  multiple = false,
  disabled = false,
  label,
  selectedText,
  onFiles,
}: CompactFilePickerProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const inputId = useId()

  return (
    <div className="inline-flex items-center gap-2">
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        className="sr-only"
        onChange={(event) => {
          onFiles(Array.from(event.currentTarget.files || []))
          event.currentTarget.value = ""
        }}
      />
      <Button
        type="button"
        variant="outline"
        size="icon"
        disabled={disabled}
        aria-label={label}
        title={label}
        onClick={() => inputRef.current?.click()}
        className="size-9 shrink-0 border-primary/30 bg-white text-primary shadow-sm hover:bg-primary/5"
      >
        <Paperclip className="size-4" />
      </Button>
      {selectedText && (
        <span className="max-w-56 truncate text-xs text-muted-foreground" title={selectedText}>
          {selectedText}
        </span>
      )}
    </div>
  )
}
