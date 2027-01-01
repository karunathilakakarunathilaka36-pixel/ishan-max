import type {Track} from '../types/music';
import {cleanFileTitle} from './format';

const DB_NAME = 'ishan-music-downloads-db';
const DB_VERSION = 1;
const STORE_NAME = 'tracks';

export interface StoredDownloadRecord {
  id: string;
  title: string;
  artist: string;
  fileSize: number;
  mimeType: string;
  addedAt: number;
  blob: Blob;
}

function openDownloadsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, {keyPath: 'id'});
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveDownloadedFiles(files: File[]): Promise<Track[]> {
  const db = await openDownloadsDb();
  const createdTracks: Track[] = [];

  for (const file of files) {
    const id = `dl-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const record: StoredDownloadRecord = {
      id,
      title: cleanFileTitle(file.name) || 'Downloaded Song',
      artist: 'Downloaded',
      fileSize: file.size,
      mimeType: file.type || 'audio/mpeg',
      addedAt: Date.now(),
      blob: file,
    };

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    createdTracks.push({
      id,
      downloadId: id,
      title: record.title,
      artist: record.artist,
      album: 'Downloads',
      source: 'local',
      duration: 0,
      artwork: '',
      fileSize: record.fileSize,
      mimeType: record.mimeType,
      localObjectUrl: URL.createObjectURL(record.blob),
      addedAt: record.addedAt,
    });
  }

  db.close();
  return createdTracks;
}

export async function loadDownloadedTracks(): Promise<Track[]> {
  try {
    const db = await openDownloadsDb();
    const records = await new Promise<StoredDownloadRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as StoredDownloadRecord[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();

    return records
      .sort((a, b) => b.addedAt - a.addedAt)
      .map((rec) => ({
        id: rec.id,
        downloadId: rec.id,
        title: rec.title,
        artist: rec.artist,
        album: 'Downloads',
        source: 'local' as const,
        duration: 0,
        artwork: '',
        fileSize: rec.fileSize,
        mimeType: rec.mimeType,
        localObjectUrl: URL.createObjectURL(rec.blob),
        addedAt: rec.addedAt,
      }));
  } catch {
    return [];
  }
}

export async function deleteDownloadedTrack(id: string): Promise<void> {
  const db = await openDownloadsDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function renameDownloadedTrack(
  id: string,
  newTitle: string,
  newArtist?: string,
): Promise<void> {
  const cleanTitle = newTitle.trim();
  if (!cleanTitle) return;
  const db = await openDownloadsDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const getReq = store.get(id);
    getReq.onsuccess = () => {
      const existing = getReq.result as StoredDownloadRecord | undefined;
      if (existing) {
        existing.title = cleanTitle;
        if (newArtist && newArtist.trim()) {
          existing.artist = newArtist.trim();
        }
        store.put(existing);
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
