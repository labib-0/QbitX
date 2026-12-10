"use client";

import { useState, useEffect, useCallback } from "react";
import Image from "next/image";
import { UploadCloud, Search, FileText, X, Check, RefreshCw, AlertCircle } from "lucide-react";

export interface UploadedAssetItem {
  id: string;
  fileName: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  category: string;
  createdAt: string;
}

interface MediaLibraryModalProps {
  courseId: string;
  lessonId?: string;
  onSelectAsset: (asset: UploadedAssetItem) => Promise<void> | void;
  onClose: () => void;
}

export function MediaLibraryModal({
  courseId,
  onSelectAsset,
  onClose,
}: MediaLibraryModalProps) {
  const [assets, setAssets] = useState<UploadedAssetItem[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  const loadAssets = useCallback(async () => {
    try {
      const res = await fetch("/api/uploads", { cache: "no-store" });
      const json = await res.json();
      if (res.ok && json.success) {
        setAssets(json.data || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAssets();
  }, [loadAssets]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("category", "course_media");
      formData.append("courseId", courseId);

      const res = await fetch("/api/uploads", {
        method: "POST",
        body: formData,
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error || "File upload failed.");
        return;
      }
      await loadAssets();
    } catch {
      setError("Network error during file upload.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const filteredAssets = assets.filter((a) =>
    a.originalName.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
      <div className="w-full max-w-3xl rounded-3xl border border-border bg-card p-6 space-y-5 shadow-2xl max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between pb-3 border-b border-border shrink-0">
          <div>
            <h3 className="font-extrabold text-lg text-foreground font-heading">
              Course Media &amp; Resource Library
            </h3>
            <p className="text-xs text-muted-foreground">
              Upload validated PNG, JPEG, WEBP, GIF, or PDF files and attach them to your lesson.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Media Library"
            className="p-1.5 rounded-xl bg-muted text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Search & Real Upload */}
        <div className="flex flex-col sm:flex-row gap-3 shrink-0">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter uploaded files..."
              className="w-full rounded-xl bg-background border border-border pl-9 pr-4 py-2 text-xs text-foreground"
            />
          </div>

          <label className="cursor-pointer px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-md shadow-sky-500/20">
            {uploading ? (
              <RefreshCw className="h-4 w-4 animate-spin" />
            ) : (
              <UploadCloud className="h-4 w-4" />
            )}
            <span>{uploading ? "Uploading..." : "Upload File"}</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,.pdf"
              onChange={handleFileUpload}
              disabled={uploading}
              className="hidden"
            />
          </label>
        </div>

        {error && (
          <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3 py-2 text-xs font-semibold text-red-500 flex items-center gap-2 shrink-0">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Asset Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 overflow-y-auto pr-1 flex-1">
          {loading ? (
            <div className="col-span-full h-36 rounded-2xl bg-muted/40 animate-pulse" />
          ) : filteredAssets.length === 0 ? (
            <div className="col-span-full p-8 text-center text-xs text-muted-foreground border border-dashed border-border rounded-2xl">
              No uploaded assets yet. Click Upload File above to add diagrams, slides, or PDFs.
            </div>
          ) : (
            filteredAssets.map((asset) => {
              const isImage = asset.mimeType.startsWith("image/");
              return (
                <div
                  key={asset.id}
                  className="p-3 rounded-2xl border border-border bg-muted/20 hover:border-sky-500/40 flex flex-col justify-between gap-2 transition-colors text-xs"
                >
                  <div className="space-y-2">
                    {isImage ? (
                      <div className="relative aspect-video rounded-xl overflow-hidden bg-slate-900 border border-border">
                        <Image
                          src={asset.url}
                          alt={asset.originalName}
                          fill
                          unoptimized
                          className="object-cover"
                        />
                      </div>
                    ) : (
                      <div className="aspect-video rounded-xl bg-slate-950/60 border border-border flex items-center justify-center text-sky-400">
                        <FileText className="h-8 w-8" />
                      </div>
                    )}
                    <div className="font-bold text-foreground truncate" title={asset.originalName}>
                      {asset.originalName}
                    </div>
                    <div className="text-[10px] text-muted-foreground flex items-center justify-between">
                      <span>{(asset.sizeBytes / 1024).toFixed(1)} KB</span>
                      <span className="uppercase">{asset.category}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void onSelectAsset(asset)}
                    className="w-full py-1.5 rounded-xl bg-sky-500/10 hover:bg-sky-500 text-sky-600 dark:text-sky-400 hover:text-white font-bold transition-colors flex items-center justify-center gap-1"
                  >
                    <Check className="h-3.5 w-3.5" /> Attach to Lesson
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
