import { useState } from "react";
import { File, Film, Image as ImageIcon } from "lucide-react";
import { imageUrl } from "../../features/catalog/catalogUtils";
export function FileThumbnail({
  fileId,
  name,
  kind = "file",
  className = "",
}: {
  fileId?: string | null;
  name: string;
  kind?: "image" | "video" | "file";
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const Icon = kind === "image" ? ImageIcon : kind === "video" ? Film : File;
  return (
    <div
      className={`grid size-12 shrink-0 place-items-center overflow-hidden rounded-lg border bg-muted ${className}`}
    >
      {fileId && kind !== "file" && !failed ? (
        <img
          src={imageUrl(fileId, "thumbnail")}
          alt={name}
          loading="lazy"
          onError={() => setFailed(true)}
          className="size-full object-cover"
        />
      ) : (
        <Icon className="size-5 text-muted-foreground" aria-label={name} />
      )}
    </div>
  );
}
