import { useRef, useState } from 'react';
import { defaultUserData, replaceUserData, updateSettings, useUserData, type Theme, type UserData } from '../state/userData';
import { pisteMap } from '../data';

export default function SettingsPage() {
  const data = useUserData();
  const s = data.settings;
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const exportData = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `pepperandski-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const importData = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text()) as UserData;
      if (parsed.version !== 1 || typeof parsed.restaurants !== 'object') throw new Error('Not a PepperandSki backup');
      replaceUserData(parsed);
      setMsg('Backup restored.');
    } catch (e) {
      setMsg(`Could not restore: ${(e as Error).message}`);
    }
  };

  return (
    <section>
      <h1>Settings</h1>

      <h2>Appearance</h2>
      <div className="segmented" role="group" aria-label="Theme">
        {(['system', 'light', 'dark'] as Theme[]).map((t) => (
          <button key={t} type="button" className={s.theme === t ? 'on' : ''} aria-pressed={s.theme === t} onClick={() => updateSettings({ theme: t })}>
            {t === 'system' ? 'Match phone' : t === 'light' ? 'Light' : 'Dark'}
          </button>
        ))}
      </div>

      <h2>Skiing</h2>
      <label className="switch">
        <input type="checkbox" checked={s.excludeBlack} onChange={(e) => updateSettings({ excludeBlack: e.target.checked })} />
        Exclude black pistes from navigation
      </label>
      <label className="switch">
        <input type="checkbox" checked={s.excludeRed} onChange={(e) => updateSettings({ excludeRed: e.target.checked })} />
        Exclude red pistes from navigation
      </label>
      <p className="muted small">Green and blue pistes are always allowed. Navigation never uses an excluded piste without asking you first.</p>

      <h2>Your data</h2>
      <p className="small">
        Favourites, visits, ratings, notes and spending are stored in this browser only. Export a backup to move them to
        another device.
      </p>
      <div className="link-row">
        <button type="button" onClick={exportData}>
          Export backup
        </button>
        <button type="button" onClick={() => fileRef.current?.click()}>
          Restore backup
        </button>
        <input ref={fileRef} type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && importData(e.target.files[0])} />
        <button
          type="button"
          className="danger"
          onClick={() => {
            if (window.confirm('Delete all favourites, visits, notes and settings on this device?')) replaceUserData(defaultUserData);
          }}
        >
          Clear all
        </button>
      </div>
      {msg && <p className="small">{msg}</p>}

      <h2>Admin</h2>
      <label className="switch">
        <input type="checkbox" checked={s.adminMode} onChange={(e) => updateSettings({ adminMode: e.target.checked })} />
        Edit mode (reposition piste-map markers)
      </label>
      <p className="muted small">
        Edit mode only changes this device; marker positions are exported as JSON and committed to the repository. A
        password-protected admin area for editing restaurants is planned (see TODO.md). Piste map publishing permission:{' '}
        <strong>{pisteMap.publishingPermission}</strong>.
      </p>
    </section>
  );
}
