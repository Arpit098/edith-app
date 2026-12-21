import { ApiError } from '../../../core/api';
import { localEvent } from '../../../core/events';
import type { AppInstaller, AppVisibility, InstallStatus, OtaInfo, OtaUpdates } from '../../../core/ports';
import { ev, fakeContext, flush, MemoryStorage } from '../../../testing/fakes';
import { apkAvailable, AUTO_CHECK_EVERY_S, CHANNEL_KEY, createAppUpdateModel, FOREGROUND_CHECK_S, SEEN_KEY, updateBanner } from '../model';

const SHA = 'a'.repeat(64);
const LATEST = {
  versionName: '0.3.0',
  versionCode: 1043,
  sha: 'abc',
  built_at: 1_800_000_000,
  runtimeVersion: 'rv1',
  size: 1000,
  sha256: SHA,
  cert_sha256: '2B:6C',
  notes: 'Settings: updates',
  release_notes: null,
  url: '/v1/app/apk/1043',
};

class FakeInstaller implements AppInstaller {
  versionName = '0.2.0';
  versionCode = 1042;
  allowed = true;
  downloads: { url: string; headers: Record<string, string>; sha256: string }[] = [];
  failures: Error[] = [];
  installed: string[] = [];
  private handler: ((s: InstallStatus, m: string) => void) | null = null;
  async download(req: { url: string; headers: Record<string, string> }, sha256: string, size: number, onProgress: (r: number, t: number) => void) {
    this.downloads.push({ ...req, sha256 });
    const fail = this.failures.shift();
    if (fail) throw fail;
    onProgress(size / 2, size);
    return { path: '/cache/app-updates/x.apk' };
  }
  canInstall = async () => this.allowed;
  openInstallSettings = jest.fn(async () => {});
  install = async (path: string) => {
    this.installed.push(path);
  };
  onStatus(h: (s: InstallStatus, m: string) => void) {
    this.handler = h;
    return () => (this.handler = null);
  }
  clearDownloads = async () => {};
  emit(s: InstallStatus, m = '') {
    this.handler?.(s, m);
  }
}

class FakeOta implements OtaUpdates {
  headers: Record<string, string> | null = null;
  next: string | null | Error = null; // the update id fetchUpdate downloads
  gate: Promise<void> | null = null; // holds fetchUpdate (a check in flight)
  fetches = 0;
  reloads = 0;
  enabled = true;
  info = (): OtaInfo => ({ enabled: this.enabled, updateId: 'u1', createdAt: 1_800_000_000, embedded: false, rolledBack: false, runtimeVersion: 'rv1' });
  setRequestHeaders(h: Record<string, string>) {
    this.headers = h;
  }
  async fetchUpdate() {
    this.fetches++;
    if (this.gate) await this.gate;
    if (this.next instanceof Error) throw this.next;
    return this.next;
  }
  async reload() {
    this.reloads++;
  }
}

class FakeVisibility implements AppVisibility {
  private handler: ((a: boolean) => void) | null = null;
  active = () => true;
  onChange(h: (a: boolean) => void) {
    this.handler = h;
    return () => (this.handler = null);
  }
  emit(a: boolean) {
    this.handler?.(a);
  }
}

function setup(latest: unknown = LATEST, data?: MemoryStorage, visibility?: FakeVisibility) {
  const ctx = fakeContext();
  ctx.transport.configure({ baseUrl: 'http://edith:8787', token: 'tok' });
  ctx.transport.on('GET /v1/app/latest', latest);
  const installer = new FakeInstaller();
  const ota = new FakeOta();
  const notes: string[] = [];
  const slept: number[] = [];
  let clock = 1_800_000_000;
  const m = createAppUpdateModel({
    bus: ctx.bus,
    api: ctx.api,
    transport: ctx.transport,
    installer,
    ota,
    data,
    visibility,
    notify: (t) => notes.push(t),
    now: () => clock,
    sleep: async (ms) => {
      slept.push(ms);
    },
    random: () => 1,
  });
  return { ctx, m, installer, ota, notes, slept, tick: (s: number) => (clock += s) };
}

describe('app update model', () => {
  it('on connect: gives expo-updates the token and checks, at most every 6 h', async () => {
    const { ctx, m, ota, notes, tick } = setup();
    ctx.bus.publish(localEvent('app.connected', { first: true }));
    await flush();
    expect(ota.headers).toEqual({ Authorization: 'Bearer tok', 'expo-channel-name': 'main' });
    expect(apkAvailable(m.store.get())).toBe(true);
    expect(notes).toEqual(['EDITH 0.3.0 is available: Settings → Update']);

    ctx.bus.publish(localEvent('app.connected', { first: false }));
    await flush();
    expect(ctx.transport.calls.filter((c) => c.path === '/v1/app/latest')).toHaveLength(1);
    tick(AUTO_CHECK_EVERY_S);
    ctx.bus.publish(localEvent('app.connected', { first: false }));
    await flush();
    expect(ctx.transport.calls.filter((c) => c.path === '/v1/app/latest')).toHaveLength(2);
    expect(notes).toHaveLength(1); // told once per version
  });

  it('reports no APK, an older APK, and a malformed answer', async () => {
    const none = setup(() => {
      throw new ApiError(404, 'no app build yet');
    });
    await none.m.check();
    expect(none.m.store.get()).toMatchObject({ latest: null, error: null, checking: false });

    const older = setup({ ...LATEST, versionCode: 1042 });
    await older.m.check();
    expect(apkAvailable(older.m.store.get())).toBe(false);

    const bad = setup({ ...LATEST, sha256: 'nope' });
    await bad.m.check();
    expect(bad.m.store.get().error).toMatch(/^App: edith sent a malformed app release/);
  });

  it('tracks OTA bundles, and explains a 401 from the placeholder header', async () => {
    const { m, ota } = setup();
    ota.next = 'u2';
    await m.check();
    expect(m.store.get().otaReady).toBe(true);
    await m.applyOta();
    expect(ota.reloads).toBe(1);

    const second = setup();
    second.ota.next = new Error('HTTP 401 unauthorized');
    await second.m.check();
    expect(second.m.store.get().error).toBe('Code update: not signed in yet; works after the next app start');

    const off = setup();
    off.ota.enabled = false;
    off.ota.next = new Error('must not be called');
    await off.m.check();
    expect(off.m.store.get().error).toBeNull();
  });

  it('downloads with the token, then opens the installer', async () => {
    const { m, installer } = setup();
    await m.check();
    await m.install();
    expect(installer.downloads).toEqual([{ url: 'http://edith:8787/v1/app/apk/1043', headers: { Authorization: 'Bearer tok' }, sha256: SHA }]);
    expect(installer.installed).toEqual(['/cache/app-updates/x.apk']);
    expect(m.store.get()).toMatchObject({ phase: 'installing', received: 500, total: 1000 });

    installer.emit('pending');
    expect(m.store.get()).toMatchObject({ phase: 'installing', message: 'Confirm in Android’s installer' });
    installer.emit('cancelled');
    expect(m.store.get()).toMatchObject({ phase: 'idle', message: 'Install cancelled' });
    installer.emit('incompatible', 'INSTALL_FAILED_UPDATE_INCOMPATIBLE');
    expect(m.store.get().phase).toBe('failed');
    expect(m.store.get().message).toMatch(/different key.*INSTALL_FAILED_UPDATE_INCOMPATIBLE/);
  });

  it('asks for the install permission first', async () => {
    const { m, installer } = setup();
    installer.allowed = false;
    await m.check();
    await m.install();
    expect(m.store.get().phase).toBe('needs-permission');
    expect(installer.downloads).toHaveLength(0);
    await m.allowInstalls();
    expect(installer.openInstallSettings).toHaveBeenCalled();
    expect(m.store.get().phase).toBe('idle');
  });

  it('retries network errors and 502/503/504 with jittered backoff, resuming', async () => {
    const flaky = setup();
    await flaky.m.check();
    flaky.installer.failures = [new ApiError(0, 'timeout'), new ApiError(503, 'busy')];
    await flaky.m.install();
    expect(flaky.installer.downloads).toHaveLength(3);
    expect(flaky.installer.installed).toHaveLength(1);
    expect(flaky.slept).toEqual([2000, 4000]); // backoffDelay with random() = 1: base, then doubled

    const giveUp = setup();
    await giveUp.m.check();
    giveUp.installer.failures = [new ApiError(0, 'a'), new ApiError(0, 'b'), new ApiError(0, 'c')];
    await giveUp.m.install();
    expect(giveUp.m.store.get()).toMatchObject({ phase: 'failed', message: 'Download failed: c' });
  });

  it('does not retry what retrying cannot fix', async () => {
    const gone = setup();
    await gone.m.check();
    gone.installer.failures = [new ApiError(404, 'not offered')];
    await gone.m.install();
    expect(gone.installer.downloads).toHaveLength(1);
    expect(gone.m.store.get()).toMatchObject({ phase: 'failed', message: 'Download failed: not offered' });

    const odd = setup();
    await odd.m.check();
    odd.installer.failures = [new Error('disk full')]; // not an ApiError: no retry
    await odd.m.install();
    expect(odd.installer.downloads).toHaveLength(1);

    const tampered = setup();
    await tampered.m.check();
    tampered.installer.failures = [new Error('SHA256_MISMATCH: deleted')];
    await tampered.m.install();
    expect(tampered.installer.downloads).toHaveLength(1);
    expect(tampered.m.store.get().message).toBe('The download didn’t match its SHA-256 and was deleted');
    expect(tampered.installer.installed).toHaveLength(0);
  });

  it('does nothing without an update or while one is running', async () => {
    const { m, installer } = setup({ ...LATEST, versionCode: 1000 });
    await m.check();
    await m.install();
    expect(installer.downloads).toHaveLength(0);
    m.dispose();
  });

  it('shows the banner once per update, remembered on the phone', async () => {
    const data = new MemoryStorage();
    const { m } = setup(LATEST, data);
    await flush();
    await m.check();
    expect(updateBanner(m.store.get())).toEqual({ key: 'apk:1043', text: 'EDITH 0.3.0 available · Install', action: 'open' });
    m.markSeen();
    expect(updateBanner(m.store.get())).toBeNull();
    expect(data.data.get(SEEN_KEY)).toBe('apk:1043');

    const again = setup(LATEST, data); // the next launch: the same update stays quiet
    await flush();
    await again.m.check();
    expect(updateBanner(again.m.store.get())).toBeNull();
    const newer = setup({ ...LATEST, versionCode: 1044, url: '/v1/app/apk/1044' }, data);
    await flush();
    await newer.m.check();
    expect(updateBanner(newer.m.store.get())?.key).toBe('apk:1044');
  });

  it('offers a downloaded code update first, and hides the banner until the seen one is read', async () => {
    let release: (v: string | null) => void = () => {};
    // `seen` is slow to read; the saved channel (none) isn't.
    const data = Object.assign(new MemoryStorage(), { get: (k: string) => (k === SEEN_KEY ? new Promise<string | null>((r) => (release = r)) : Promise.resolve(null)) });
    const { m, ota } = setup(LATEST, data);
    ota.next = 'u2';
    await m.check();
    expect(updateBanner(m.store.get())).toBeNull(); // `seen` not read yet: never flash a seen banner
    release('apk:1043'); // seen before, but a code update came since
    await flush();
    expect(updateBanner(m.store.get())).toEqual({ key: 'ota:u2', text: 'Update ready · Restart', action: 'restart' });
    m.store.set((s) => ({ ...s, phase: 'downloading' }));
    expect(updateBanner(m.store.get())).toBeNull();
  });

  it('restart to update: downloads the code update if needed, then reloads', async () => {
    const { m, ota, notes } = setup();
    ota.next = 'u2';
    await m.restartToUpdate();
    expect(ota.reloads).toBe(1);
    expect(m.store.get()).toMatchObject({ otaReady: true, otaId: 'u2', restarting: false, seen: 'ota:u2' });

    const none = setup();
    await none.m.restartToUpdate();
    expect(none.ota.reloads).toBe(0);
    expect(none.notes).toEqual(['No code update to restart on']);
    expect(notes).toEqual([]);
  });

  it('checks at once when edith announces an update, and on coming back after an hour', async () => {
    const visibility = new FakeVisibility();
    const { ctx, m, tick } = setup(LATEST, undefined, visibility);
    const checks = () => ctx.transport.calls.filter((c) => c.path === '/v1/app/latest').length;
    ctx.bus.publish(localEvent('app.connected', { first: true }));
    await flush();
    ctx.bus.publish(ev('app.update_available', { kind: 'ota', id: 'u2', summary: 'New: x' }));
    await flush();
    expect(checks()).toBe(2); // not held back by the 6-hour limit
    visibility.emit(true);
    await flush();
    expect(checks()).toBe(2);
    tick(FOREGROUND_CHECK_S);
    visibility.emit(false);
    visibility.emit(true);
    await flush();
    expect(checks()).toBe(3);
    m.dispose();
  });

  it('opening Settings → Updates marks it seen and checks unless it just did', async () => {
    const { ctx, m } = setup();
    m.opened();
    await flush();
    await flush();
    expect(ctx.transport.calls.filter((c) => c.path === '/v1/app/latest')).toHaveLength(1);
    expect(m.store.get().seen).toBe('apk:1043');
    m.opened();
    await flush();
    expect(ctx.transport.calls.filter((c) => c.path === '/v1/app/latest')).toHaveLength(1);
  });

  it('keys the banner on the downloaded bundle, so a later one shows again after a dismiss', async () => {
    const { m, ota } = setup();
    ota.next = 'u2';
    await m.check();
    m.markSeen();
    expect(updateBanner(m.store.get())).toBeNull();
    ota.next = 'u3'; // another code update before the restart
    await m.check();
    expect(updateBanner(m.store.get())).toEqual({ key: 'ota:u3', text: 'Update ready · Restart', action: 'restart' });
  });

  it('an announcement during a check runs one more check after it', async () => {
    const { ctx, m, ota } = setup();
    let open: () => void = () => {};
    ota.gate = new Promise((r) => (open = r));
    const first = m.check();
    await flush();
    ctx.bus.publish(ev('app.update_available', { kind: 'ota', id: 'u2', summary: 'New: x' }));
    ctx.bus.publish(ev('app.update_available', { kind: 'ota', id: 'u2', summary: 'New: x' }));
    ota.next = 'u2';
    ota.gate = null;
    open();
    await first;
    for (let i = 0; i < 4; i++) await flush();
    expect(ota.fetches).toBe(2); // the first check, then exactly one more
    expect(m.store.get()).toMatchObject({ checking: false, otaReady: true, otaId: 'u2' });
  });

  describe('update channel (main or beta)', () => {
    const BETA = { ...LATEST, versionCode: 1050, versionName: '0.4.0-beta', url: '/v1/app/apk/1050' };

    it('switching asks beta, saves it, gives expo-updates the channel, and offers only beta’s build', async () => {
      const data = new MemoryStorage();
      const { ctx, m, ota } = setup(LATEST, data);
      ctx.transport.on('GET /v1/app/latest?channel=beta', BETA);
      await m.check();
      expect(m.store.get().latest?.versionCode).toBe(1043);
      ctx.bus.publish(localEvent('app.connected', { first: false }));
      await flush();
      await m.setChannel('beta');
      await flush();
      expect(m.store.get().channel).toBe('beta');
      expect(m.store.get().latest?.versionCode).toBe(1050);
      expect(ota.headers).toEqual({ Authorization: 'Bearer tok', 'expo-channel-name': 'beta' });
      expect(await data.get(CHANNEL_KEY)).toBe('beta');
      expect(ctx.transport.calls.map((c) => c.path)).toContain('/v1/app/latest?channel=beta');
    });

    it('a saved beta is read before the first check: main is never asked', async () => {
      const data = new MemoryStorage();
      await data.set(CHANNEL_KEY, 'beta');
      const { ctx, m, ota } = setup(LATEST, data);
      ctx.transport.on('GET /v1/app/latest?channel=beta', BETA);
      ctx.bus.publish(localEvent('app.connected', { first: true }));
      await flush();
      await flush();
      expect(m.store.get().channel).toBe('beta');
      expect(ota.headers?.['expo-channel-name']).toBe('beta');
      expect(ctx.transport.calls.filter((c) => c.path.startsWith('/v1/app/latest')).map((c) => c.path)).toEqual(['/v1/app/latest?channel=beta']);
    });

    it('back to main on a newer beta build: main’s older build is not offered (no downgrade)', async () => {
      const data = new MemoryStorage();
      await data.set(CHANNEL_KEY, 'beta');
      const { ctx, m } = setup(LATEST, data);
      m.store.set((s) => ({ ...s, installed: { versionName: '0.4.0-beta', versionCode: 1050 } })); // beta's build; main's newest is 1043
      await m.setChannel('main');
      await flush();
      expect(m.store.get().latest?.versionCode).toBe(1043);
      expect(apkAvailable(m.store.get())).toBe(false);
      expect(ctx.transport.calls.map((c) => c.path)).toContain('/v1/app/latest');
    });

    it('an unknown saved value is main', async () => {
      const data = new MemoryStorage();
      await data.set(CHANNEL_KEY, 'nightly');
      const { m } = setup(LATEST, data);
      await m.check();
      expect(m.store.get().channel).toBe('main');
    });
  });
});
