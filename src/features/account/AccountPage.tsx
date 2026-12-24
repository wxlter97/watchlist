import { useEffect, useState, type FormEvent } from "react";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { InstallSection } from "../../components/InstallPrompt";
import { DonateLink } from "../../components/DonateLink";
import { Button, Notice, SectionLabel, TextField } from "../../components/ui";
import type { Profile } from "../../lib/cloud";
import { FIREBASE_CONFIGURED } from "../../lib/firebaseConfig";
import { useLang } from "../../lib/i18n";
import { DataSection, NotificationsSection, Preferences } from "./SettingsSections";
import { SharesSection } from "./SharesSection";
import {
  createProfile,
  deleteAccount,
  deleteProfile,
  preloadAccount,
  renameProfile,
  selectProfile,
  signIn,
  signOut,
  useSession,
} from "../../lib/session";

export function AccountPage() {
  const { t } = useLang();
  const status = useSession((s) => s.status);

  return (
    <div className="pt-6">
      <h1 className="display text-[39px]">{t("account.title")}</h1>
      {/* En desktop, la cuenta a la izquierda y los ajustes a la derecha; en móvil, una columna. */}
      <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-2 lg:items-start lg:gap-12">
        <div className="min-w-0 space-y-10">
          {status === "signedIn" ? (
            <>
              <SignedInCard />
              <Profiles />
              <SharesSection />
            </>
          ) : (
            <GuestCard loading={status === "loading"} />
          )}
          <DonateLink variant="card" />
        </div>
        <div className="min-w-0 space-y-10">
          <InstallSection />
          <Preferences />
          <NotificationsSection />
          <DataSection />
        </div>
      </div>
    </div>
  );
}

/** Códigos de Firebase Auth que se explican con su causa y qué hacer; el resto muestra el código. */
const SIGN_IN_ERRORS: Record<string, string> = {
  "auth/popup-blocked": "popupBlocked",
  "auth/network-request-failed": "network",
  "auth/unauthorized-domain": "domain",
  "auth/too-many-requests": "tooMany",
  "auth/user-disabled": "disabled",
  "auth/operation-not-supported-in-this-environment": "environment",
  "auth/web-storage-unsupported": "environment",
  "native/not-configured": "native",
};

function AuthError() {
  const { t } = useLang();
  const code = useSession((s) => s.authError);
  if (!code) return null;
  return (
    <Notice tone="error">
      <p>{t(`account.signInErrors.${SIGN_IN_ERRORS[code] ?? "other"}`, { code })}</p>
    </Notice>
  );
}

function GuestCard({ loading }: { loading: boolean }) {
  const { t } = useLang();
  // Firebase listo antes del clic: el popup de Google tiene que abrirse en el mismo gesto.
  useEffect(preloadAccount, []);
  return (
    <section className="space-y-4">
      <div className="border-2 border-line bg-surface">
        <div className="label border-b-2 border-line bg-faro px-3.5 py-2.5 font-bold text-tinta">{t("account.guest")}</div>
        <div className="space-y-4 p-4">
          <p className="max-w-[58ch] leading-[1.55] text-fg-soft">{t("account.guestBody")}</p>
          {FIREBASE_CONFIGURED ? (
            <Button variant="primary" disabled={loading} onClick={() => void signIn()}>
              {t("account.signIn")}
            </Button>
          ) : (
            <Notice>
              <p>{t("account.unconfigured")}</p>
            </Notice>
          )}
        </div>
      </div>
      <AuthError />
    </section>
  );
}

function SignedInCard() {
  const { t } = useLang();
  const user = useSession((s) => s.user)!;
  const [pending, setPending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<"reauth" | "failed" | null>(null);

  const handleDelete = async () => {
    setBusy(true);
    setDeleteError(null);
    try {
      if ((await deleteAccount()) === "reauth") setDeleteError("reauth");
    } catch (err) {
      console.error("[deleteAccount]", err);
      setDeleteError("failed");
    }
    setDeleting(false);
    setBusy(false);
  };

  const handleSignOut = async (force: boolean) => {
    setBusy(true);
    const result = await signOut(force);
    if (result === "pending") setPending(true);
    setBusy(false);
  };

  return (
    <section className="space-y-4">
      <div className="flex items-center gap-4 border-2 border-line bg-surface p-4">
        {user.photoURL ? (
          <img src={user.photoURL} alt="" referrerPolicy="no-referrer" className="size-12 border-2 border-line" />
        ) : (
          <span className="display grid size-12 place-items-center border-2 border-line bg-faro text-2xl text-tinta">
            {user.displayName[0]}
          </span>
        )}
        <div className="min-w-0">
          <p className="label text-muted">{t("account.signedInAs")}</p>
          <p className="truncate font-semibold">{user.displayName}</p>
          {user.email && <p className="truncate font-mono text-xs text-muted">{user.email}</p>}
        </div>
      </div>
      {pending ? (
        <Notice tone="error">
          <p>{t("account.signOutPending")}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="danger" disabled={busy} onClick={() => void handleSignOut(true)}>
              {t("account.signOutAnyway")}
            </Button>
            <Button onClick={() => setPending(false)}>{t("common.cancel")}</Button>
          </div>
        </Notice>
      ) : (
        <Button disabled={busy} onClick={() => void handleSignOut(false)}>
          {t("account.signOut")}
        </Button>
      )}
      {deleteError && (
        <Notice tone="error">
          <p>{t(deleteError === "reauth" ? "deleteAccount.reauth" : "deleteAccount.failed")}</p>
        </Notice>
      )}
      <Button variant="danger" disabled={busy} onClick={() => setDeleting(true)}>
        {t("deleteAccount.title")}
      </Button>
      <ConfirmDialog
        open={deleting}
        title={t("deleteAccount.title")}
        confirmLabel={t("deleteAccount.confirm")}
        cancelLabel={t("common.cancel")}
        onCancel={() => setDeleting(false)}
        onConfirm={() => void handleDelete()}
      >
        <p>{t("deleteAccount.hint")}</p>
      </ConfirmDialog>
    </section>
  );
}

function Profiles() {
  const { t } = useLang();
  const profiles = useSession((s) => s.profiles);
  const activeId = useSession((s) => s.activeProfileId);
  const [name, setName] = useState("");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    createProfile(name);
    setName("");
  };

  return (
    <section>
      <SectionLabel>{t("account.profiles")}</SectionLabel>
      <p className="mb-4 max-w-[58ch] text-sm leading-[1.55] text-fg-soft">{t("account.profilesHint")}</p>
      <ul className="space-y-3">
        {profiles.map((p) => (
          <ProfileRow key={p.id} profile={p} active={p.id === activeId} canDelete={profiles.length > 1} />
        ))}
      </ul>
      <form onSubmit={submit} className="mt-4 flex items-end gap-2">
        <TextField
          label={t("account.newProfile")}
          value={name}
          maxLength={30}
          onChange={(e) => setName(e.target.value)}
          className="flex-1"
        />
        <Button type="submit" variant="primary" disabled={!name.trim()}>
          {t("account.create")}
        </Button>
      </form>
    </section>
  );
}

function ProfileRow({ profile, active, canDelete }: { profile: Profile; active: boolean; canDelete: boolean }) {
  const { t } = useLang();
  const [mode, setMode] = useState<"view" | "rename" | "delete">("view");
  const [name, setName] = useState(profile.name);
  const [deleting, setDeleting] = useState(false);

  return (
    <li className={`border-2 bg-surface ${active ? "border-line" : "border-line-soft"}`}>
      <div className="flex items-center gap-3 p-3">
        <span
          aria-hidden
          className={`display grid size-10 shrink-0 place-items-center border-2 border-line text-xl ${active ? "bg-faro text-tinta" : ""}`}
        >
          {profile.avatar}
        </span>
        <p className="min-w-0 flex-1 truncate font-semibold">{profile.name}</p>
        {active ? (
          <span className="label border-2 border-tinta bg-faro px-2 py-1 font-bold text-tinta">{t("account.active")}</span>
        ) : (
          <Button onClick={() => selectProfile(profile.id)}>{t("account.use")}</Button>
        )}
      </div>

      {mode === "view" && (
        <div className="flex gap-4 border-t-2 border-line-soft px-3 py-2">
          <button type="button" className="text-link uppercase" onClick={() => setMode("rename")}>
            {t("account.rename")}
          </button>
          {canDelete && (
            <button type="button" className="text-link text-alerta uppercase" onClick={() => setMode("delete")}>
              {t("account.delete")}
            </button>
          )}
        </div>
      )}

      {mode === "rename" && (
        <form
          className="flex items-end gap-2 border-t-2 border-line-soft p-3"
          onSubmit={(e) => {
            e.preventDefault();
            renameProfile(profile.id, name);
            setMode("view");
          }}
        >
          <TextField label={t("account.name")} value={name} maxLength={30} onChange={(e) => setName(e.target.value)} className="flex-1" autoFocus />
          <Button type="submit" variant="primary" disabled={!name.trim()}>
            {t("common.save")}
          </Button>
        </form>
      )}

      {mode === "delete" && (
        <div className="border-t-2 border-line-soft p-3">
          <Notice tone="error">
            <p>{t("account.deleteConfirm", { name: profile.name })}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                variant="danger"
                disabled={deleting}
                onClick={async () => {
                  setDeleting(true);
                  await deleteProfile(profile.id).catch((err) => console.error(err));
                  setDeleting(false);
                  setMode("view");
                }}
              >
                {t("account.deleteYes")}
              </Button>
              <Button onClick={() => setMode("view")}>{t("common.cancel")}</Button>
            </div>
          </Notice>
        </div>
      )}
    </li>
  );
}
