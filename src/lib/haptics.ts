/** Vibración breve al marcar (solo en la app nativa). `success`: algo se completó. */
export function haptic(kind: "light" | "success") {
  if (!__NATIVE__) return;
  void import("@capacitor/haptics")
    .then(({ Haptics, ImpactStyle, NotificationType }) =>
      kind === "success" ? Haptics.notification({ type: NotificationType.Success }) : Haptics.impact({ style: ImpactStyle.Light }),
    )
    .catch(() => undefined);
}
