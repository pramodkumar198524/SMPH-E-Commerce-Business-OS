import { PublicStoreSettings } from '../types/commerce';
import { sanitizeId } from './commerceHelpers';

interface ZipEntry {
  name: string;
  content: string;
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Builds a valid uncompressed (STORE) PKZIP archive in-browser with zero dependencies.
 */
export function createZipBlob(entries: ZipEntry[]): Blob {
  const encoder = new TextEncoder();
  const localChunks: Uint8Array[] = [];
  const centralChunks: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const dataBytes = encoder.encode(entry.content);
    const checksum = crc32(dataBytes);

    // Local file header (30 bytes + filename)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8
    lv.setUint16(8, 0, true); // STORE (no compression)
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localChunks.push(localHeader, dataBytes);

    // Central directory header (46 bytes + filename)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralChunks.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralChunks.reduce((sum, c) => sum + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const blobParts: BlobPart[] = [
    ...localChunks.map((u) => u.buffer as ArrayBuffer),
    ...centralChunks.map((u) => u.buffer as ArrayBuffer),
    eocd.buffer as ArrayBuffer,
  ];
  return new Blob(blobParts, { type: 'application/zip' });
}

export function downloadAndroidApkBuildKit(
  settings: PublicStoreSettings,
  liveAppUrl: string,
): void {
  const cleanUrl = liveAppUrl.startsWith('http')
    ? liveAppUrl.replace(/\/+$/, '')
    : `https://${settings.customDomain}`;
  const originUrl = new URL(cleanUrl);
  const host = originUrl.host;
  const packageId = settings.androidPackageId || 'in.vyaparbazaar.app';
  const appName = settings.androidAppName || settings.storeName;
  const launcherName = appName.slice(0, 12);
  const slug = sanitizeId(settings.storeName.toLowerCase()) || 'vyaparbazaar';

  const twaManifest = {
    packageId,
    host,
    name: appName,
    launcherName,
    display: 'standalone',
    themeColor: '#064e3b',
    themeColorDark: '#022c22',
    navigationColor: '#064e3b',
    navigationColorDark: '#022c22',
    navigationDividerColor: '#064e3b',
    navigationDividerColorDark: '#022c22',
    backgroundColor: '#F9F9F8',
    enableNotifications: true,
    startUrl: '/',
    iconUrl: `${originUrl.origin}/pwa-512x512.png`,
    maskableIconUrl: `${originUrl.origin}/pwa-maskable-512x512.png`,
    splashScreenFadeOutDuration: 300,
    signingKey: {
      path: './android.keystore',
      alias: 'android',
    },
    appVersionName: '1.0.0',
    appVersionCode: 1,
    shortcuts: [
      {
        name: 'Delivery Boy App',
        shortName: 'Rider App',
        url: `${originUrl.origin}/?app=delivery-boy`,
        chosenIconUrl: `${originUrl.origin}/pwa-192x192.png`,
      },
    ],
    generatorApp: 'bubblewrap-cli',
    webManifestUrl: `${originUrl.origin}/manifest.webmanifest`,
    fallbackType: 'customtabs',
    orientation: 'any',
  };

  const capacitorConfig = {
    appId: packageId,
    appName,
    webDir: 'dist',
    server: {
      url: originUrl.origin,
      cleartext: originUrl.protocol === 'http:',
    },
    android: {
      allowMixedContent: false,
      backgroundColor: '#F9F9F8',
    },
  };

  const assetLinks = [
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: {
        namespace: 'android_app',
        package_name: packageId,
        sha256_cert_fingerprints: [
          'REPLACE_WITH_YOUR_KEYSTORE_SHA256_FINGERPRINT',
        ],
      },
    },
  ];

  const buildScript = `#!/usr/bin/env bash
set -euo pipefail

echo "=== Building signed Android APK for ${appName} (${packageId}) ==="
echo "Web Manifest: ${originUrl.origin}/manifest.webmanifest"

if ! command -v bubblewrap >/dev/null 2>&1; then
  echo "Installing @bubblewrap/cli..."
  npm install -g @bubblewrap/cli
fi

if [ ! -f ./app/build.gradle ]; then
  bubblewrap init --manifest="${originUrl.origin}/manifest.webmanifest"
fi

bubblewrap build
echo "Done! Signed APK generated as app-release-signed.apk"
`;

  const readme = `${appName} — Android APK Build Kit
========================================

Package ID: ${packageId}
Live Website URL: ${originUrl.origin}
Web Manifest URL: ${originUrl.origin}/manifest.webmanifest

IMPORTANT NOTE:
1. Instant 1-Click Install on Mobile (Recommended):
   Open ${originUrl.origin}/?install=1 in Google Chrome on any Android phone
   and tap "Install App". Android automatically generates & installs a native
   WebAPK icon on your home screen in 1 tap—no unknown-sources warning needed.

2. Build a Standalone .APK File (for WhatsApp / Sideload / Google Play):
   A browser cannot compile a binary .apk directly without Android SDK/JDK.
   Use either option below with this kit:

   Option A — No-Code Online APK (PWABuilder):
   1) Open https://www.pwabuilder.com
   2) Paste: ${originUrl.origin}
   3) Click "Package for Stores" -> "Android" -> Download APK & AAB bundle.

   Option B — Command Line (Bubblewrap TWA):
   1) Ensure Node.js 18+ and JDK 17 + Android SDK are installed.
   2) Run: chmod +x build-apk.sh && ./build-apk.sh
   3) Output file: app-release-signed.apk

   Option C — Capacitor Android Wrapper:
   1) Copy capacitor.config.json into your project root.
   2) Run: npx cap add android && npx cap open android
   3) Build -> Generate Signed Bundle / APK in Android Studio.
`;

  const zipBlob = createZipBlob([
    { name: 'twa-manifest.json', content: JSON.stringify(twaManifest, null, 2) },
    { name: 'capacitor.config.json', content: JSON.stringify(capacitorConfig, null, 2) },
    { name: 'assetlinks.json', content: JSON.stringify(assetLinks, null, 2) },
    { name: 'build-apk.sh', content: buildScript },
    { name: 'README.txt', content: readme },
  ]);

  const url = URL.createObjectURL(zipBlob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${slug}-android-apk-kit.zip`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
