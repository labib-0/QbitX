"use client";

import { useState } from "react";
import { Upload, FileText, X, AlertCircle } from "lucide-react";

interface ProfileUploaderProps {
  label: string;
  accept?: string;
  description?: string;
  onFileSelect: (file: File | null) => void;
  required?: boolean;
  maxBytes?: number;
}

const DEFAULT_MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED_UPLOAD_MIME = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "application/pdf",
]);

export function ProfileUploader({
  label,
  accept = "image/png,image/jpeg,image/webp,image/gif,.pdf",
  description = "PNG, JPG, WEBP, or PDF up to 10MB",
  onFileSelect,
  required = false,
  maxBytes = DEFAULT_MAX_BYTES,
}: ProfileUploaderProps) {
  const [file, setFile] = useState<File | null>(null);
  const [validationError, setValidationError] = useState<string>("");

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setValidationError("");
    if (e.target.files && e.target.files[0]) {
      const selected = e.target.files[0];
      if (!ALLOWED_UPLOAD_MIME.has(selected.type)) {
        setValidationError("Unsupported file type. Please upload a PNG, JPG, WEBP, GIF, or PDF.");
        onFileSelect(null);
        return;
      }
      const typeLimit = selected.type.startsWith("image/") ? Math.min(maxBytes, 5 * 1024 * 1024) : maxBytes;
      if (selected.size > typeLimit) {
        setValidationError(
          `File is too large (${(selected.size / (1024 * 1024)).toFixed(1)} MB). Max ${(typeLimit / (1024 * 1024)).toFixed(0)} MB.`
        );
        onFileSelect(null);
        return;
      }
      setFile(selected);
      onFileSelect(selected);
    }
  };

  const removeFile = () => {
    setFile(null);
    setValidationError("");
    onFileSelect(null);
  };

  return (
    <div className="space-y-1.5 w-full">
      <label className="block text-xs font-semibold text-slate-300">
        {label} {required && <span className="text-red-400">*</span>}
      </label>

      {!file ? (
        <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-800 rounded-xl p-4 bg-slate-950/60 hover:bg-slate-900 hover:border-sky-500/50 transition-all cursor-pointer group">
          <Upload className="h-5 w-5 text-slate-400 group-hover:text-sky-400 transition-colors mb-1" />
          <span className="text-xs font-semibold text-slate-300">Click to upload file</span>
          <span className="text-[10px] text-slate-500 mt-0.5">{description}</span>
          <input type="file" accept={accept} onChange={handleChange} className="hidden" />
        </label>
      ) : (
        <div className="flex items-center justify-between p-3 rounded-xl bg-slate-950 border border-emerald-500/30 text-xs">
          <div className="flex items-center gap-2 text-slate-200 truncate">
            <FileText className="h-4 w-4 text-emerald-400 shrink-0" />
            <span className="truncate font-medium">{file.name}</span>
            <span className="text-[10px] text-slate-500 shrink-0">
              ({(file.size / 1024).toFixed(0)} KB)
            </span>
          </div>
          <button
            type="button"
            onClick={removeFile}
            aria-label="Remove uploaded file"
            className="p-1 rounded-lg text-slate-400 hover:text-red-400 hover:bg-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {validationError && (
        <p className="flex items-center gap-1.5 text-[11px] font-medium text-red-400">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{validationError}</span>
        </p>
      )}
    </div>
  );
}
