/**
 * The owner's own tool: write a notification, try it on this phone, send it to
 * readers. The server decides who may use it and who receives it; readers never
 * reach any of this.
 */
import { PRIMARY_BACKEND_URL, getAuthHeaders } from '@/lib/api-config';
import { authenticatedFetch } from '@/lib/device-credential';

/** `app_update` tells everyone about a new version. `news` goes to readers who asked for it. */
export type AnnouncementKind = 'app_update' | 'news';

export const ANNOUNCEMENT_LIMITS = { title: 60, body: 200 } as const;

const TIMEOUT_MS = 30_000;
const DID_NOT_WORK = 'That didn’t work. Try again.';

export interface AnnouncementText {
  title: string;
  body: string;
}

export interface SentAnnouncement extends AnnouncementText {
  id: string;
  kind: AnnouncementKind;
  version: string | null;
  recipients: number;
  createdAt: string;
  stoppedAt: string | null;
  sent: number;
  waiting: number;
  /** Tried and given up on. The same version can be announced again to reach these. */
  failed: number;
}

export interface AnnouncementDesk {
  /** Null when the App Store didn't answer. */
  storeVersion: string | null;
  /** How many phones each kind would reach now. */
  audience: Record<AnnouncementKind, number>;
  announcements: SentAnnouncement[];
}

/** Carries words fit to show. */
export class AnnouncementError extends Error {
  constructor(message: string, readonly code: string | null = null) {
    super(message);
  }
}

async function request<T>(path: string, body?: object): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await authenticatedFetch(`${PRIMARY_BACKEND_URL}/api/announcements${path}`, {
      method: body ? 'POST' : 'GET',
      headers: await getAuthHeaders(),
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: controller.signal,
    });
    const answer = await response.json().catch(() => null) as (T & { error?: { code?: string; message?: string } }) | null;
    if (!response.ok || !answer) throw new AnnouncementError(answer?.error?.message ?? DID_NOT_WORK, answer?.error?.code);
    return answer;
  } catch (error) {
    if (error instanceof AnnouncementError) throw error;
    throw new AnnouncementError('Unfold’s server didn’t answer. Try again.');
  } finally {
    clearTimeout(timer);
  }
}

export function loadAnnouncements(): Promise<AnnouncementDesk> {
  return request('');
}

export async function tryAnnouncement(kind: AnnouncementKind, text: AnnouncementText): Promise<void> {
  await request('/test', { kind, ...text });
}

/** Sending the same `id` again never sends twice, so a lost answer can be retried. */
export function sendAnnouncement(input: AnnouncementText & {
  id: string;
  kind: AnnouncementKind;
  storeVersion: string | null;
  appVersion: string | null;
}): Promise<{ recipients: number }> {
  return request('', input);
}

export function stopAnnouncement(id: string): Promise<{ heldBack: number }> {
  return request(`/${id}/stop`, {});
}
