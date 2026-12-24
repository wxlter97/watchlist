import { CapacitorHttp } from "@capacitor/core";
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import type { ShareResult } from "../share";

// Compartir con la hoja del sistema. Los archivos pasan por la carpeta temporal de la app.

const isCancel = (err: unknown) => /cancel/i.test(err instanceof Error ? err.message : String(err));

async function share(options: Parameters<typeof Share.share>[0]): Promise<ShareResult> {
  try {
    await Share.share(options);
    return "shared";
  } catch (err) {
    if (isCancel(err)) return "cancelled";
    throw err;
  }
}

export async function shareUrl(link: { title: string; url: string }): Promise<void> {
  await share(link);
}

export async function shareText(content: string, fileName: string): Promise<ShareResult> {
  const { uri } = await Filesystem.writeFile({ path: fileName, data: content, directory: Directory.Cache, encoding: Encoding.UTF8 });
  return share({ files: [uri] });
}

export async function shareImage(url: string, { title, text, fileName }: { title: string; text: string; fileName: string }): Promise<ShareResult> {
  const res = await CapacitorHttp.get({ url, responseType: "blob" });
  // Con responseType "blob" el cuerpo llega en base64.
  if (res.status !== 200 || typeof res.data !== "string") throw new Error(`og ${res.status}`);
  const { uri } = await Filesystem.writeFile({ path: `${fileName}.png`, data: res.data, directory: Directory.Cache });
  return share({ title, text, files: [uri] });
}
