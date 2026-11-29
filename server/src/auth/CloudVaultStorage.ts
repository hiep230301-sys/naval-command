import fs from 'node:fs';
import path from 'node:path';
import type { AccountMatchRecord } from '@naval-command/shared';

export interface StoredUserRecord {
  id: string;
  username: string;
  email: string | null;
  displayName: string;
  avatarColor: string;
  passwordSalt: string;
  passwordHash: string;
  recoverySalt: string | null;
  recoveryHash: string | null;
  elo: number;
  pvpWins: number;
  pvpLosses: number;
  pvpDraws: number;
  totalMatches: number;
  createdAt: number;
  updatedAt: number;
  matches: AccountMatchRecord[];
}

export interface VaultData {
  version: 1;
  updatedAt: number;
  users: StoredUserRecord[];
}

export interface CloudVaultOptions {
  localFilePath?: string | null;
  githubToken?: string;
  githubRepo?: string;
  githubFilePath?: string;
}

export class CloudVaultStorage {
  private readonly localFilePath: string | null;
  private readonly githubToken: string | null;
  private readonly githubRepo: string | null;
  private readonly githubFilePath: string;
  private remoteSha: string | null = null;
  private pendingData: VaultData | null = null;
  private isFlushing = false;

  constructor(options: CloudVaultOptions = {}) {
    this.localFilePath =
      options.localFilePath === undefined ? null : options.localFilePath;
    this.githubToken = (options.githubToken ?? process.env.VAULT_GITHUB_TOKEN ?? '').trim() || null;
    this.githubRepo = (options.githubRepo ?? process.env.VAULT_GITHUB_REPO ?? '').trim() || null;
    this.githubFilePath = (options.githubFilePath ?? 'vault.json').replace(/^\/+/, '');
  }

  public isCloudEnabled(): boolean {
    return Boolean(this.githubToken && this.githubRepo);
  }

  public async loadInitial(): Promise<VaultData> {
    if (this.githubToken && this.githubRepo) {
      try {
        const remote = await this.fetchRemoteVault();
        if (remote) {
          this.writeLocalSync(remote);
          return remote;
        }
      } catch (err) {
        console.warn('[CloudVault] Remote load warning, falling back to local cache:', err);
      }
    }

    const local = this.readLocalSync();
    if (local) return local;

    return {
      version: 1,
      updatedAt: Date.now(),
      users: [],
    };
  }

  public saveSnapshot(data: VaultData): void {
    const clone: VaultData = JSON.parse(JSON.stringify(data)) as VaultData;
    this.writeLocalSync(clone);

    if (this.githubToken && this.githubRepo) {
      this.pendingData = clone;
      void this.flushRemoteQueue();
    }
  }

  private readLocalSync(): VaultData | null {
    if (!this.localFilePath) return null;
    try {
      if (!fs.existsSync(this.localFilePath)) return null;
      const raw = fs.readFileSync(this.localFilePath, 'utf8');
      const parsed = JSON.parse(raw) as VaultData;
      if (parsed && Array.isArray(parsed.users)) {
        return parsed;
      }
    } catch {
      // ignore corrupted local file
    }
    return null;
  }

  private writeLocalSync(data: VaultData): void {
    if (!this.localFilePath) return;
    try {
      const dir = path.dirname(this.localFilePath);
      fs.mkdirSync(dir, { recursive: true });
      const tmp = `${this.localFilePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
      fs.renameSync(tmp, this.localFilePath);
    } catch {
      // ignore local disk write errors in read-only containers
    }
  }

  private async fetchRemoteVault(): Promise<VaultData | null> {
    if (!this.githubToken || !this.githubRepo) return null;
    const url = `https://api.github.com/repos/${this.githubRepo}/contents/${this.githubFilePath}`;
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${this.githubToken}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
    });

    if (res.status === 404) {
      this.remoteSha = null;
      return null;
    }

    if (!res.ok) {
      throw new Error(`GitHub Vault GET status ${res.status}`);
    }

    const payload = (await res.json()) as { sha?: string; content?: string };
    if (payload.sha) {
      this.remoteSha = payload.sha;
    }
    if (!payload.content) return null;

    const decoded = Buffer.from(payload.content.replace(/\s+/g, ''), 'base64').toString('utf8');
    const parsed = JSON.parse(decoded) as VaultData;
    if (parsed && Array.isArray(parsed.users)) {
      return parsed;
    }
    return null;
  }

  private async flushRemoteQueue(): Promise<void> {
    if (this.isFlushing) return;
    this.isFlushing = true;

    try {
      while (this.pendingData && this.githubToken && this.githubRepo) {
        const snapshot = this.pendingData;
        this.pendingData = null;
        await this.pushRemoteSnapshotWithRetry(snapshot);
      }
    } catch (err) {
      console.warn('[CloudVault] Remote sync warning:', err);
    } finally {
      this.isFlushing = false;
    }
  }

  private async pushRemoteSnapshotWithRetry(snapshot: VaultData): Promise<void> {
    if (!this.githubToken || !this.githubRepo) return;
    const url = `https://api.github.com/repos/${this.githubRepo}/contents/${this.githubFilePath}`;
    const contentBase64 = Buffer.from(JSON.stringify(snapshot), 'utf8').toString('base64');

    for (let attempt = 0; attempt < 2; attempt++) {
      const body: Record<string, unknown> = {
        message: `sync vault (${snapshot.users.length} accounts)`,
        content: contentBase64,
      };
      if (this.remoteSha) {
        body.sha = this.remoteSha;
      }

      const res = await fetch(url, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${this.githubToken}`,
          Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json',
          'X-GitHub-Api-Version': '2022-11-28',
        },
        body: JSON.stringify(body),
      });

      if (res.ok) {
        const json = (await res.json()) as { content?: { sha?: string } };
        if (json.content?.sha) {
          this.remoteSha = json.content.sha;
        }
        return;
      }

      if ((res.status === 409 || res.status === 422) && attempt === 0) {
        await this.fetchRemoteVault();
        continue;
      }

      throw new Error(`GitHub Vault PUT status ${res.status}`);
    }
  }
}
