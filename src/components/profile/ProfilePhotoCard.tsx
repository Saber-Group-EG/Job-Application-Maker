import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Camera, Trash2 } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useLocale } from "../../context/LocaleContext";
import { authKeys } from "../../hooks/queries/useAuth";
import { usersService } from "../../services/usersService";
import { uploadToR2 } from "../../utils/uploadToR2";
import UserAvatar from "../common/UserAvatar";
import { Button, Card } from "../ui/kit";

const MAX_BYTES = 10 * 1024 * 1024;
const SIDE = 512;

// Crops the picture to a centred square and shrinks it to 512px, so every
// avatar loads fast. Fails for formats the browser can't draw (e.g. HEIC).
function toSquare(file: File): Promise<File> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const crop = Math.min(img.naturalWidth, img.naturalHeight);
      const side = Math.min(SIDE, crop);
      const canvas = document.createElement("canvas");
      canvas.width = side;
      canvas.height = side;
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("canvas"));
      ctx.drawImage(
        img,
        (img.naturalWidth - crop) / 2,
        (img.naturalHeight - crop) / 2,
        crop,
        crop,
        0,
        0,
        side,
        side
      );
      canvas.toBlob(
        (blob) => (blob ? resolve(new File([blob], "avatar.jpg", { type: "image/jpeg" })) : reject(new Error("encode"))),
        "image/jpeg",
        0.88
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("decode"));
    };
    img.src = url;
  });
}

// Account settings card: upload, replace or remove the user's own picture.
export default function ProfilePhotoCard() {
  const { user } = useAuth();
  const { t } = useLocale();
  const queryClient = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"upload" | "remove" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const name = user?.fullName || user?.email || "";

  async function save(profilePhoto: string | null) {
    const updated = await usersService.updateProfile({ profilePhoto });
    queryClient.setQueryData(authKeys.currentUser(), (old: unknown) =>
      old && typeof old === "object" ? { ...old, profilePhoto: updated?.profilePhoto ?? profilePhoto } : old
    );
    await queryClient.invalidateQueries({ queryKey: authKeys.currentUser() });
  }

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null);
    if (!file.type.startsWith("image/")) return setError(t("profilePhotoNotImage", "common"));
    if (file.size > MAX_BYTES) return setError(t("profilePhotoTooBig", "common"));
    setBusy("upload");
    try {
      let square: File;
      try {
        square = await toSquare(file);
      } catch {
        throw new Error(t("profilePhotoNotImage", "common"));
      }
      const url = await uploadToR2(square, "avatars");
      await save(url);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    setError(null);
    setBusy("remove");
    try {
      await save(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-center gap-4">
        <UserAvatar name={name} src={user?.profilePhoto} className="size-16 text-lg" />
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{t("profilePhoto", "common")}</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t("profilePhotoDesc", "common")}</p>
          {error && <p className="mt-1 text-sm text-red-600 dark:text-red-400">{error}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            icon={<Camera className="size-4" />}
            onClick={() => input.current?.click()}
            loading={busy === "upload"}
            disabled={busy !== null}
          >
            {user?.profilePhoto ? t("changePhoto", "common") : t("uploadPhoto", "common")}
          </Button>
          {user?.profilePhoto && (
            <Button
              variant="ghost"
              icon={<Trash2 className="size-4" />}
              onClick={remove}
              loading={busy === "remove"}
              disabled={busy !== null}
            >
              {t("removePhoto", "common")}
            </Button>
          )}
        </div>
        <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={onPick} />
      </div>
    </Card>
  );
}
