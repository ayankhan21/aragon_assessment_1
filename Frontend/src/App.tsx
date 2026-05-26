import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import type { ChangeEvent } from "react";
import axios from "axios";

const api = axios.create({
  baseURL: "http://localhost:3000",
});

const R2_BASE_URL =
  "https://8c7ba26bb63fd9a74c04d0af0d0c05e8.r2.cloudflarestorage.com/aragon-ai-ayankhan";

type UploadStatus = "uploading" | "accepted" | "rejected";

type UploadItem = {
  id: string;
  serverId?: string;
  file?: File;
  originalName: string;
  previewUrl: string;
  status: UploadStatus;
  progress: number;
  message: string;
  reason?: string;
  issues?: string[];
  mimeType?: string;
  size?: number;
};

function App() {
  const [items, setItems] = useState<UploadItem[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [activePanel, setActivePanel] = useState<
    "requirements" | "restrictions"
  >("requirements");
  const [statusMessage, setStatusMessage] = useState(
    "Drop HEIC, PNG, or JPEG files here or click to select.",
  );

  const acceptedItems = items.filter((item) => item.status === "accepted");
  const rejectedItems = items.filter((item) => item.status === "rejected");
  const uploadingItems = items.filter((item) => item.status === "uploading");

  const progress = useMemo(() => {
    const total = items.length;
    if (!total) return 0;
    return Math.round(
      ((acceptedItems.length + rejectedItems.length) / total) * 100,
    );
  }, [acceptedItems.length, rejectedItems.length, items.length]);

  const fetchImages = async () => {
    type RawImage = {
      id: string;
      originalName: string;
      key?: string;
      status: string;
      rejectionReason?: string;
      mimeType?: string;
      size?: number;
    };

    try {
      const response = await api.get<{
        success: boolean;
        data: RawImage[];
      }>("/images");
      if (response.data?.success && Array.isArray(response.data.data)) {
        const hydrated = response.data.data.map((image) => ({
          id: `server-${image.id}`,
          serverId: image.id,
          originalName: image.originalName,
          previewUrl: image.key
            ? `${R2_BASE_URL}/${encodeURIComponent(image.key)}`
            : "",
          status: image.status.toLowerCase() as UploadStatus,
          progress: 100,
          message:
            image.status === "ACCEPTED"
              ? "Ready to generate with AI"
              : (image.rejectionReason ?? "Rejected by backend"),
          reason: image.rejectionReason,
          issues: image.rejectionReason ? [image.rejectionReason] : undefined,
          mimeType: image.mimeType,
          size: image.size,
        }));
        setItems(hydrated);
      }
    } catch (error) {
      console.error(error);
      setStatusMessage("Unable to load saved images from the server.");
    }
  };

  useEffect(() => {
    const load = async () => {
      await fetchImages();
    };
    void load();
  }, []);

  const uploadImage = async (item: UploadItem) => {
    const formData = new FormData();
    if (item.file) {
      formData.append("image", item.file);
    }

    try {
      const response = await api.post("/images", formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
        onUploadProgress: (progressEvent) => {
          const percent = progressEvent.total
            ? Math.round((progressEvent.loaded / progressEvent.total) * 100)
            : 0;
          setItems((current) =>
            current.map((entry) =>
              entry.id === item.id
                ? {
                    ...entry,
                    progress: Math.min(90, Math.max(20, percent)),
                    message: "Uploading to server...",
                  }
                : entry,
            ),
          );
        },
      });

      const payload = response.data?.data;
      const status = payload?.status === "ACCEPTED" ? "accepted" : "rejected";
      const reason =
        status === "rejected"
          ? (payload?.rejectionReason ?? response.data?.message)
          : undefined;

      setItems((current) =>
        current.map((entry) =>
          entry.id === item.id
            ? {
                ...entry,
                serverId: payload?.id,
                status,
                progress: 100,
                message:
                  status === "accepted"
                    ? "Ready to generate with AI"
                    : (reason ?? "Upload rejected"),
                reason,
                issues: reason ? [reason] : undefined,
              }
            : entry,
        ),
      );

      setStatusMessage(
        status === "accepted"
          ? `✔ ${item.originalName} accepted.`
          : `⚠ ${item.originalName} rejected by the server.`,
      );
    } catch (error: unknown) {
      const reason = axios.isAxiosError(error)
        ? (error.response?.data?.message ?? "Upload failed. Please try again.")
        : "Upload failed. Please try again.";

      setItems((current) =>
        current.map((entry) =>
          entry.id === item.id
            ? {
                ...entry,
                status: "rejected",
                progress: 100,
                message: "Needs a stronger photo",
                reason,
                issues: reason ? [reason] : undefined,
              }
            : entry,
        ),
      );
      setStatusMessage(`⚠ ${item.originalName} rejected: ${reason}`);
    }
  };

  const handleFileBatch = (files: FileList | null) => {
    if (!files?.length) return;

    const newItems = Array.from(files).map((file) => ({
      id: `local-${file.name}-${file.size}-${file.lastModified}-${Date.now()}`,
      file,
      originalName: file.name,
      previewUrl: URL.createObjectURL(file),
      status: "uploading" as const,
      progress: 8,
      message: "Uploading to server...",
      mimeType: file.type,
      size: file.size,
    }));

    setItems((current) => [...newItems, ...current]);
    setStatusMessage(
      `${newItems.length} photo${newItems.length > 1 ? "s" : ""} uploaded.`,
    );
    newItems.forEach((item) => uploadImage(item));
  };

  const handleFileSelection = (event: ChangeEvent<HTMLInputElement>) => {
    handleFileBatch(event.target.files);
    event.target.value = "";
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragActive(false);
    handleFileBatch(event.dataTransfer.files);
  };

  const removeItem = async (id: string) => {
    const removed = items.find((item) => item.id === id);
    if (!removed) return;

    if (removed.serverId) {
      try {
        await api.delete(`/images/${removed.serverId}`);
      } catch (error) {
        console.error(error);
        setStatusMessage("Unable to remove photo from server.");
        return;
      }
    }

    if (removed.previewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(removed.previewUrl);
    }

    setItems((current) => current.filter((item) => item.id !== id));
    setStatusMessage("Photo removed from the queue.");
  };

  const retryItem = (id: string) => {
    const target = items.find((item) => item.id === id);
    if (!target?.file) return;

    const refreshed: UploadItem = {
      ...target,
      status: "uploading",
      progress: 10,
      message: "Uploading to server...",
      reason: undefined,
      issues: undefined,
    };

    setItems((current) =>
      current.map((item) => (item.id === id ? refreshed : item)),
    );
    uploadImage(refreshed);
    setStatusMessage("Retrying upload on selected photo.");
  };

  const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragActive(true);
  };

  const handleDragLeave = () => {
    setDragActive(false);
  };

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-6 py-4 xl:px-8">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-3xl bg-gradient-to-br from-orange-400 to-orange-600 text-white shadow-glow">
              <span className="text-lg font-semibold">A</span>
            </div>
            <div>
              <p className="text-sm uppercase tracking-[0.28em] text-slate-500">
                AragonAI
              </p>
              <p className="text-base font-semibold text-slate-900">
                Photo Onboarding
              </p>
            </div>
          </div>
          <nav className="hidden items-center gap-8 text-sm text-slate-600 md:flex">
            <a href="#" className="transition hover:text-slate-900">
              Overview
            </a>
            <a href="#" className="transition hover:text-slate-900">
              Guidelines
            </a>
            <a
              href="#"
              className="rounded-full border border-slate-200 px-4 py-2 transition hover:border-orange-400 hover:bg-orange-50 hover:text-orange-600"
            >
              Help
            </a>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-8 xl:px-8">
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
          className="mb-10 overflow-hidden rounded-[32px] bg-white/90 p-6 shadow-soft ring-1 ring-slate-200/70"
        >
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <p className="text-xs uppercase tracking-[0.3em] text-orange-500">
                AI Photo Flow
              </p>
              <h1 className="mt-4 text-4xl font-semibold tracking-tight text-slate-900 md:text-5xl">
                Upload your best photos for premium AI enhancement.
              </h1>
              <p className="mt-4 max-w-2xl text-base leading-7 text-slate-600">
                This onboarding flow helps you submit clean, validated images
                with instant AI feedback — all designed to feel polished and
                effortless.
              </p>
            </div>
            <div className="rounded-3xl bg-slate-50 p-4 shadow-sm ring-1 ring-slate-200/70">
              <p className="text-sm font-medium text-slate-700">Step 2 of 4</p>
              <div className="mt-3 h-4 overflow-hidden rounded-full bg-slate-200">
                <motion.div
                  initial={false}
                  animate={{ width: `${Math.max(progress, 18)}%` }}
                  transition={{ duration: 0.7, ease: "easeOut" }}
                  className="h-full rounded-full bg-gradient-to-r from-orange-400 to-orange-600"
                />
              </div>
              <p className="mt-3 text-sm text-slate-500">
                Progress: {progress}% complete
              </p>
            </div>
          </div>
        </motion.section>

        <div className="grid gap-8 xl:grid-cols-[0.9fr_1.1fr]">
          <motion.div
            initial={{ opacity: 0, x: -24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.55, ease: "easeOut" }}
            className="rounded-[32px] border border-slate-200/80 bg-white/90 p-6 shadow-soft"
          >
            <div className="flex flex-col gap-4">
              <div className="space-y-3">
                <p className="text-sm uppercase tracking-[0.3em] text-slate-500">
                  Upload photos
                </p>
                <h2 className="text-3xl font-semibold text-slate-900">
                  Drag, drop, or choose files
                </h2>
                <p className="max-w-2xl text-base leading-7 text-slate-600">
                  The system validates each image for clarity, lighting, and
                  framing — then groups them into accepted and rejected content
                  automatically.
                </p>
              </div>

              <UploadPanel
                dragActive={dragActive}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onFileChange={handleFileSelection}
                statusMessage={statusMessage}
              />

              <div className="mt-4 space-y-4">
                <UploadQueue uploadingItems={uploadingItems} />
                <AccordionSection
                  title="Photo Requirements"
                  isOpen={activePanel === "requirements"}
                  onToggle={() => setActivePanel("requirements")}
                >
                  <ul className="space-y-3 text-sm text-slate-600">
                    <li>• Face should be clearly visible and in focus.</li>
                    <li>• Use natural lighting and avoid strong shadows.</li>
                    <li>
                      • Keep the subject centered with a clean background.
                    </li>
                  </ul>
                </AccordionSection>
                <AccordionSection
                  title="Photo Restrictions"
                  isOpen={activePanel === "restrictions"}
                  onToggle={() => setActivePanel("restrictions")}
                >
                  <ul className="space-y-3 text-sm text-slate-600">
                    <li>• No screenshots, watermarks, or collages.</li>
                    <li>• Avoid filters, heavy makeup, and sunglasses.</li>
                    <li>• Do not upload identical or duplicate images.</li>
                  </ul>
                </AccordionSection>
              </div>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.55, ease: "easeOut" }}
            className="space-y-6"
          >
            <ImageGrid
              title="Accepted photos"
              items={acceptedItems}
              tint="emerald"
              emptyMessage="No accepted images yet. Upload a clean photo to see it here."
              onRemove={removeItem}
            />
            <ImageGrid
              title="Rejected photos"
              items={rejectedItems}
              tint="rose"
              emptyMessage="No rejected photos yet. Rejected images will appear with feedback here."
              onRemove={removeItem}
              onRetry={retryItem}
            />
          </motion.div>
        </div>
      </main>
    </div>
  );
}

function UploadPanel({
  dragActive,
  onDragOver,
  onDragLeave,
  onDrop,
  onFileChange,
  statusMessage,
}: {
  dragActive: boolean;
  onDragOver: (event: React.DragEvent<HTMLDivElement>) => void;
  onDragLeave: () => void;
  onDrop: (event: React.DragEvent<HTMLDivElement>) => void;
  onFileChange: (event: ChangeEvent<HTMLInputElement>) => void;
  statusMessage: string;
}) {
  return (
    <div
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className={`group relative overflow-hidden rounded-[28px] border-2 border-dashed ${
        dragActive
          ? "border-orange-400 bg-orange-50/40"
          : "border-slate-300 bg-slate-50"
      } p-8 transition-all duration-300`}
    >
      <div className="pointer-events-none absolute inset-0 bg-soft-gradient opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
      <div className="relative flex flex-col items-center justify-center gap-5 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-white/90 shadow-sm ring-1 ring-slate-200">
          <svg
            className="h-8 w-8 text-orange-500"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
            <path d="M7 11l5-5 5 5" />
            <path d="M12 6v12" />
          </svg>
        </div>
        <div className="space-y-3">
          <p className="text-xl font-semibold text-slate-900">
            Drag & drop your photos
          </p>
          <p className="max-w-xl text-sm leading-6 text-slate-500">
            Supported formats: HEIC, PNG, JPEG. Upload crisp headshots,
            portrait-style photos or full-body images.
          </p>
        </div>
        <label className="inline-flex cursor-pointer items-center justify-center rounded-full bg-gradient-to-r from-orange-500 to-orange-600 px-6 py-3 text-sm font-semibold text-white shadow-glow transition hover:brightness-105">
          Select files
          <input
            type="file"
            className="sr-only"
            accept=".heic,.png,.jpeg,.jpg,image/heic,image/png,image/jpeg"
            multiple
            onChange={onFileChange}
          />
        </label>
        <p className="text-sm text-slate-500">{statusMessage}</p>
      </div>
    </div>
  );
}

function UploadQueue({ uploadingItems }: { uploadingItems: UploadItem[] }) {
  return (
    <div className="rounded-[26px] border border-slate-200/80 bg-slate-50 p-4 shadow-sm">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <p className="text-sm uppercase tracking-[0.3em] text-slate-500">
            Upload queue
          </p>
          <p className="mt-1 text-base font-semibold text-slate-900">
            Active uploads
          </p>
        </div>
        <div className="rounded-full bg-slate-100 px-3 py-1 text-sm font-medium text-slate-700">
          {uploadingItems.length} in progress
        </div>
      </div>

      <div className="space-y-4">
        <AnimatePresence>
          {uploadingItems.length > 0 ? (
            uploadingItems.map((item) => (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.35, ease: "easeOut" }}
                className="overflow-hidden rounded-3xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="flex items-center gap-4">
                  <img
                    src={item.previewUrl}
                    alt={item.originalName}
                    className="h-16 w-16 rounded-2xl object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-slate-900">
                      {item.originalName}
                    </p>
                    <p className="mt-1 text-sm text-slate-500">
                      {item.message}
                    </p>
                  </div>
                </div>
                <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-200">
                  <motion.div
                    initial={false}
                    animate={{ width: `${item.progress}%` }}
                    transition={{ duration: 0.45, ease: "easeOut" }}
                    className="h-full rounded-full bg-gradient-to-r from-orange-400 to-orange-600"
                  />
                </div>
              </motion.div>
            ))
          ) : (
            <div className="grid gap-3 py-12 text-center text-sm text-slate-500">
              <p className="font-medium text-slate-900">
                No uploads in progress
              </p>
              <p>
                Uploaded photos will appear in the list while AI validates them.
              </p>
            </div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

function ImageGrid({
  title,
  items,
  tint,
  emptyMessage,
  onRemove,
  onRetry,
}: {
  title: string;
  items: UploadItem[];
  tint: "emerald" | "rose";
  emptyMessage: string;
  onRemove: (id: string) => void;
  onRetry?: (id: string) => void;
}) {
  const borderClass =
    tint === "emerald"
      ? "border-emerald-200/80 bg-emerald-50/70"
      : "border-rose-200/80 bg-rose-50/70";

  return (
    <section className={`rounded-[32px] border ${borderClass} p-6 shadow-sm`}>
      <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm uppercase tracking-[0.28em] text-slate-500">
            {title}
          </p>
          <p className="mt-2 text-2xl font-semibold text-slate-900">
            {items.length} photo{items.length === 1 ? "" : "s"}
          </p>
        </div>
        <p className="text-sm text-slate-600">
          {title === "Accepted photos"
            ? "Ready for your AI generation flow."
            : "See why the AI flagged these uploads."}
        </p>
      </div>

      {items.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-200/80 bg-white/80 px-5 py-12 text-center text-sm text-slate-500">
          {emptyMessage}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <AnimatePresence>
            {items.map((item) => (
              <motion.div
                key={item.id}
                layout
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.35, ease: "easeOut" }}
                className="group overflow-hidden rounded-[28px] border border-slate-200 bg-white shadow-sm"
              >
                <div className="relative overflow-hidden">
                  <img
                    src={item.previewUrl}
                    alt={item.originalName}
                    className="h-48 w-full object-cover transition duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-x-4 top-4 flex items-center justify-between rounded-2xl bg-white/90 px-3 py-2 backdrop-blur-sm">
                    <span
                      className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${
                        tint === "emerald"
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-rose-100 text-rose-700"
                      }`}
                    >
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${tint === "emerald" ? "bg-emerald-500" : "bg-rose-500"}`}
                      />
                      {item.status === "accepted" ? "Accepted" : "Rejected"}
                    </span>
                    <button
                      type="button"
                      onClick={() => onRemove(item.id)}
                      className="rounded-full bg-white/85 p-2 text-slate-500 transition hover:text-slate-900"
                    >
                      <span className="sr-only">Remove photo</span>✕
                    </button>
                  </div>
                </div>

                <div className="space-y-4 p-5">
                  <div>
                    <h3 className="text-lg font-semibold text-slate-900 truncate">
                      {item.originalName}
                    </h3>
                    <p className="mt-2 text-sm text-slate-500">
                      {item.status === "accepted" ? item.message : item.reason}
                    </p>
                  </div>

                  {item.status === "rejected" && item.issues?.length ? (
                    <div className="space-y-2 rounded-3xl border border-rose-100 bg-rose-50/80 p-4 text-sm text-rose-700">
                      <p className="font-semibold">Rejection reason</p>
                      <ul className="space-y-1">
                        {item.issues.map((issue) => (
                          <li key={issue}>• {issue}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  <div className="flex flex-wrap gap-3">
                    {item.status === "rejected" && onRetry && item.file ? (
                      <button
                        type="button"
                        onClick={() => onRetry(item.id)}
                        className="rounded-full bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
                      >
                        Retry validation
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => onRemove(item.id)}
                      className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </section>
  );
}

function AccordionSection({
  title,
  isOpen,
  onToggle,
  children,
}: {
  title: string;
  isOpen: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-[28px] border border-slate-200 bg-white shadow-sm">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left text-base font-semibold text-slate-900 transition hover:bg-slate-50"
      >
        <span>{title}</span>
        <span className="text-slate-500">{isOpen ? "−" : "+"}</span>
      </button>
      <AnimatePresence>
        {isOpen ? (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.28, ease: "easeOut" }}
            className="border-t border-slate-200/80 px-5 py-4 text-sm text-slate-600"
          >
            {children}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

export default App;
