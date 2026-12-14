import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

declare global {
  interface Window {
    electronAPI?: {
      isElectron?: boolean;
      platform?: string;
      quitApp?: () => void;
      printPage?: () => Promise<{ ok: boolean; error?: string | null }>;
      saveBinaryFile?: (payload: {
        fileName: string;
        base64Data: string;
        filters?: { name: string; extensions: string[] }[];
      }) => Promise<{ saved: boolean; canceled?: boolean; filePath?: string }>;
    };
    AndroidPrintBridge?: {
      printCurrentView?: (jobName: string) => void;
    };
  }
}

export function isNativeAndroid(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

export function isElectronDesktop(): boolean {
  return typeof window !== 'undefined' && Boolean(window.electronAPI?.isElectron);
}

export function getDevicePlatformLabel(): 'Windows Desktop' | 'Android Tablet / Mobile' | 'Web Browser' {
  if (isElectronDesktop()) return 'Windows Desktop';
  if (isNativeAndroid()) return 'Android Tablet / Mobile';
  return 'Web Browser';
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  const CHUNK_SIZE = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    const chunk = bytes.subarray(i, i + CHUNK_SIZE);
    binary += String.fromCharCode.apply(null, Array.from(chunk));
  }
  return btoa(binary);
}

async function dataToUint8Array(data: Blob | Uint8Array | string): Promise<Uint8Array> {
  if (data instanceof Uint8Array) return data;
  if (typeof data === 'string') return new TextEncoder().encode(data);
  const ab = await data.arrayBuffer();
  return new Uint8Array(ab);
}

/**
 * Saves/shares a generated file cleanly across Web Browser, Windows Electron,
 * and Capacitor Android APK (where <a download="blob:..."> is unsupported).
 */
export async function saveOrShareFile(params: {
  fileName: string;
  data: Blob | Uint8Array | string;
  mimeType: string;
}): Promise<void> {
  const { fileName, data, mimeType } = params;
  const safeName = fileName.replace(/[/\\?%*:|"<>]/g, '_');

  if (isNativeAndroid()) {
    const bytes = await dataToUint8Array(data);
    const base64Data = uint8ArrayToBase64(bytes);
    const cachePath = `exports/${Date.now()}_${safeName}`;

    await Filesystem.writeFile({
      path: cachePath,
      data: base64Data,
      directory: Directory.Cache,
      recursive: true,
    });

    const uriResult = await Filesystem.getUri({
      path: cachePath,
      directory: Directory.Cache,
    });

    await Share.share({
      title: safeName,
      text: `Brahmani Milk Dairy, Gundau — ${safeName}`,
      files: [uriResult.uri],
      dialogTitle: `Save or Share ${safeName}`,
    });
    return;
  }

  const blob =
    data instanceof Blob
      ? data
      : new Blob([data instanceof Uint8Array ? (data as BlobPart) : data], { type: mimeType });

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Triggers printing across Web, Windows Electron, and Android Capacitor WebView.
 * On Android APK, invokes AndroidPrintBridge (android.print.PrintManager).
 */
export function triggerPlatformPrint(jobName = 'Brahmani_Milk_Dairy_Report'): void {
  if (
    typeof window !== 'undefined' &&
    window.AndroidPrintBridge &&
    typeof window.AndroidPrintBridge.printCurrentView === 'function'
  ) {
    window.AndroidPrintBridge.printCurrentView(jobName);
    return;
  }
  window.print();
}
