import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import type {
  AppSettings,
  BridgeStatus,
  EngineLogEntry,
  FlowCharacter,
  FlowProject,
  RenderProgressEvent,
  StudioTab,
  SystemHealth,
} from './shared/types';
import { getStudioApi } from './lib/studioApi';
import { TitleBar } from './components/TitleBar';
import { TabStoryboard } from './components/TabStoryboard';
import { TabCharacters } from './components/TabCharacters';
import { TabLibrary } from './components/TabLibrary';
import { TabVideoEngine } from './components/TabVideoEngine';
import { TabFlowEditor } from './components/TabFlowEditor';
import { TabAutomationHub } from './components/TabAutomationHub';
import { ProjectDrawer } from './components/ProjectDrawer';

interface ToastItem {
  id: number;
  kind: 'ok' | 'error' | 'info';
  message: string;
}

export default function App() {
  const api = getStudioApi();

  const [projects, setProjects] = useState<FlowProject[]>([]);
  const [activeProject, setActiveProject] = useState<FlowProject | null>(null);
  const [activeTab, setActiveTab] = useState<StudioTab>('storyboard');
  const [libraryChars, setLibraryChars] = useState<FlowCharacter[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [bridgeStatus, setBridgeStatus] = useState<BridgeStatus | null>(null);
  const [logs, setLogs] = useState<EngineLogEntry[]>([]);

  const [showProjects, setShowProjects] = useState(false);
  const [isRunningChars, setIsRunningChars] = useState(false);
  const [isRunningShots, setIsRunningShots] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [renderProgress, setRenderProgress] = useState<RenderProgressEvent | null>(null);
  const [exportedVideoUrl, setExportedVideoUrl] = useState<string | undefined>(undefined);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const saveTimerRef = useRef<number | null>(null);
  const projectRef = useRef<FlowProject | null>(null);
  useEffect(() => {
    projectRef.current = activeProject;
  }, [activeProject]);

  const notify = useCallback((kind: ToastItem['kind'], message: string) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-3), { id, kind, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const pushLocalLog = useCallback(
    (scope: EngineLogEntry['scope'], level: EngineLogEntry['level'], message: string) => {
      const d = new Date();
      const time = [d.getHours(), d.getMinutes(), d.getSeconds()]
        .map((n) => String(n).padStart(2, '0'))
        .join(':');
      setLogs((prev) => [
        ...prev.slice(-150),
        { id: `${Date.now()}_${Math.random()}`, time, scope, level, message },
      ]);
    },
    []
  );

  // Bootstrap studio state + listeners
  useEffect(() => {
    let mounted = true;
    (async () => {
      const [h, s, b, list, lib] = await Promise.all([
        api.getHealth(),
        api.getSettings(),
        api.getBridgeStatus(),
        api.listProjects(),
        api.listLibraryCharacters(),
      ]);
      if (!mounted) return;
      setHealth(h);
      setSettings(s);
      setBridgeStatus(b);
      setLibraryChars(lib);

      if (list.length > 0) {
        setProjects(list);
        setActiveProject(list[0]);
      } else {
        const fresh = await api.createProject('New Story');
        if (!mounted) return;
        setProjects([fresh]);
        setActiveProject(fresh);
      }
    })();

    const offLog = api.onEngineLog((entry) => {
      setLogs((prev) => [...prev.slice(-150), entry]);
    });
    const offStatus = api.onBridgeStatus((st) => setBridgeStatus(st));
    const offRender = api.onRenderProgress((evt) => setRenderProgress(evt));

    const pollBridge = window.setInterval(() => {
      api.getBridgeStatus().then((st) => st && setBridgeStatus(st)).catch(() => {});
    }, 3000);

    return () => {
      mounted = false;
      offLog();
      offStatus();
      offRender();
      window.clearInterval(pollBridge);
    };
  }, [api]);

  const commitProject = useCallback((next: FlowProject) => {
    projectRef.current = next;
    setActiveProject(next);
    setProjects((prev) => prev.map((p) => (p.id === next.id ? next : p)));
  }, []);

  const persistDebounced = useCallback(
    (next: FlowProject) => {
      commitProject(next);
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => {
        api.saveProject(next).catch(() => {});
      }, 280);
    },
    [api, commitProject]
  );

  const updateProject = useCallback(
    (patch: Partial<FlowProject>) => {
      const cur = projectRef.current;
      if (!cur) return;
      persistDebounced({ ...cur, ...patch });
    },
    [persistDebounced]
  );

  const handleCreateProject = async (name: string) => {
    const created = await api.createProject(name);
    projectRef.current = created;
    setProjects((prev) => [created, ...prev]);
    setActiveProject(created);
    setActiveTab('storyboard');
    setExportedVideoUrl(undefined);
    setRenderProgress(null);
    notify('ok', `Created story "${created.name}"`);
  };

  const handleDeleteProject = async (projectId: string) => {
    await api.deleteProject(projectId);
    const rem = projects.filter((p) => p.id !== projectId);
    setProjects(rem);
    if (activeProject?.id === projectId && rem[0]) {
      projectRef.current = rem[0];
      setActiveProject(rem[0]);
    }
    notify('info', 'Project deleted.');
  };

  // Tab 2: Character Studio Automation
  const handleRunSingleCharacter = async (charId: string, manageBusy = true) => {
    const cur = projectRef.current;
    if (!cur) return;
    const char = cur.characters.find((c) => c.id === charId);
    if (!char) return;

    if (manageBusy) setIsRunningChars(true);
    updateProject({
      characters: cur.characters.map((c) =>
        c.id === charId ? { ...c, status: 'creating', error: undefined } : c
      ),
    });

    try {
      const updatedChar = await api.createCharacterOnFlow(char);
      const latest = projectRef.current;
      if (latest) {
        const nextProj: FlowProject = {
          ...latest,
          characters: latest.characters.map((c) => (c.id === charId ? updatedChar : c)),
        };
        commitProject(nextProj);
        const saved = await api.saveProject(nextProj).catch(() => nextProj);
        commitProject(saved);
      }
      setLibraryChars(await api.listLibraryCharacters().catch(() => libraryChars));
      notify('ok', `Character '${char.name}' synced & cached!`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Character creation failed';
      pushLocalLog('character', 'error', msg);
      const latest = projectRef.current;
      if (latest) {
        updateProject({
          characters: latest.characters.map((c) =>
            c.id === charId ? { ...c, status: 'error', error: msg } : c
          ),
        });
      }
      notify('error', msg);
    } finally {
      if (manageBusy) setIsRunningChars(false);
    }
  };

  const handleRunAllCharacters = async () => {
    const cur = projectRef.current;
    if (!cur) return;
    setIsRunningChars(true);
    try {
      const ids = cur.characters.map((c) => c.id);
      for (const id of ids) {
        await handleRunSingleCharacter(id, false);
      }
    } finally {
      setIsRunningChars(false);
    }
  };

  const handleSaveToLibrary = async (char: FlowCharacter) => {
    await api.saveLibraryCharacter(char);
    setLibraryChars(await api.listLibraryCharacters());
    notify('ok', `Saved '${char.name}' to Global Character Library.`);
  };

  const handleDeleteLibraryChar = async (idOrName: string) => {
    await api.deleteLibraryCharacter(idOrName);
    setLibraryChars(await api.listLibraryCharacters());
    notify('info', 'Removed character from Global Library.');
  };

  const handleImportLibCharIntoStory = (char: FlowCharacter) => {
    const cur = projectRef.current;
    if (!cur) return;
    if (cur.characters.some((c) => c.name.toLowerCase() === char.name.toLowerCase())) {
      notify('info', `'${char.name}' is already in current story.`);
      return;
    }
    updateProject({ characters: [...cur.characters, { ...char, id: `char_${Date.now()}` }] });
    notify('ok', `Added '${char.name}' to current story.`);
  };

  const handleUploadCharToFlow = async (char: FlowCharacter) => {
    try {
      await api.uploadCharacterToFlow(char);
      notify('ok', `Uploaded '${char.name}' to active Google Flow project.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Upload failed');
    }
  };

  // Tab 4: Video Generation Engine
  const handleRunSingleShot = async (shotId: string, demoMode = false) => {
    const cur = projectRef.current;
    if (!cur) return;

    updateProject({
      shots: cur.shots.map((s) =>
        s.id === shotId ? { ...s, status: 'running', error: undefined } : s
      ),
    });

    try {
      const res = await api.generateShotOnFlow({
        project: projectRef.current || cur,
        shotId,
        demoMode,
      });
      const latest = projectRef.current;
      if (latest) {
        const nextProj: FlowProject = {
          ...latest,
          shots: latest.shots.map((s) =>
            s.id === shotId
              ? {
                  ...s,
                  status: 'ready',
                  progress: 100,
                  videoPath: res.videoPath,
                  videoUrl: res.videoUrl,
                  actualDurationSec: res.actualDurationSec,
                  fileSizeBytes: res.fileSizeBytes,
                  error: undefined,
                }
              : s
          ),
        };
        commitProject(nextProj);
        const saved = await api.saveProject(nextProj).catch(() => nextProj);
        commitProject(saved);
      }
      pushLocalLog('video', 'ok', `Shot ${shotId} ready (${res.actualDurationSec}s).`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Shot generation failed';
      pushLocalLog('video', 'error', `${shotId}: ${msg}`);
      const latest = projectRef.current;
      if (latest) {
        updateProject({
          shots: latest.shots.map((s) =>
            s.id === shotId ? { ...s, status: 'error', error: msg } : s
          ),
        });
      }
      notify('error', msg);
    }
  };

  const handleRunAllShots = async (demoMode = false) => {
    const cur = projectRef.current;
    if (!cur) return;
    setIsRunningShots(true);
    pushLocalLog(
      'video',
      'info',
      `Starting Video Generation for '${cur.name}' (${cur.shots.length} shots)...`
    );
    try {
      const shotIds = cur.shots.map((s) => s.id);
      for (const id of shotIds) {
        await handleRunSingleShot(id, demoMode);
      }
    } finally {
      setIsRunningShots(false);
    }
    notify('ok', 'Shot queue run finished!');
  };

  const handleImportShotClip = async (shotId: string) => {
    const cur = projectRef.current;
    if (!cur) return;
    const picked = await api.pickFile({
      kind: 'video',
      copyToProject: { projectId: cur.id, subfolder: 'clips', fileNamePrefix: shotId },
    });
    if (!picked) return;
    const updated: FlowProject = {
      ...cur,
      shots: cur.shots.map((s) =>
        s.id === shotId
          ? {
              ...s,
              videoPath: picked.filePath,
              videoUrl: picked.fileUrl,
              actualDurationSec: picked.durationSec || s.durationSec,
              status: 'ready',
              progress: 100,
              error: undefined,
            }
          : s
      ),
    };
    const saved = await api.saveProject(updated);
    commitProject(saved);
    notify('ok', `Attached ${picked.fileName} to ${shotId}`);
  };

  const handleChangeFolder = async () => {
    const picked = await api.pickFile({ kind: 'directory' });
    if (picked?.filePath) {
      updateProject({ downloadFolder: picked.filePath });
      notify('ok', `Story download folder updated: ${picked.filePath}`);
    }
  };

  const handleScanFolder = async () => {
    const cur = projectRef.current;
    if (!cur) return;
    const found = await api.scanFolderClips(cur.downloadFolder);
    if (found.length === 0) {
      notify('info', 'No MP4 clips found in story download folder yet.');
      return;
    }
    const nextShots = cur.shots.map((s, idx) => {
      const byName = found.find((f) => f.fileName.toLowerCase().includes(s.id.toLowerCase()));
      const match = byName || found[idx];
      if (!match) return s;
      return {
        ...s,
        videoPath: match.filePath,
        videoUrl: match.videoUrl,
        actualDurationSec: match.durationSec || s.durationSec,
        fileSizeBytes: match.sizeBytes,
        status: 'ready' as const,
      };
    });
    const saved = await api.saveProject({ ...cur, shots: nextShots });
    commitProject(saved);
    notify('ok', `Linked ${found.length} MP4 clips from folder!`);
  };

  const handlePauseToggle = async () => {
    const res = await api.pauseEngine(!isPaused);
    setIsPaused(res.paused);
  };

  const handleStopEngine = async () => {
    await api.stopEngine();
    setIsRunningChars(false);
    setIsRunningShots(false);
    setIsPaused(false);
    notify('info', 'Stopped Google Flow automation engine.');
  };

  // Tab 5: Editor Audio/Watermark/Export
  const handleUploadBgm = async () => {
    const cur = projectRef.current;
    if (!cur) return;
    const picked = await api.pickFile({
      kind: 'audio',
      copyToProject: { projectId: cur.id, subfolder: 'audio', fileNamePrefix: 'bgm' },
    });
    if (!picked) return;
    updateProject({ audio: { ...cur.audio, bgmPath: picked.filePath, bgmName: picked.fileName } });
    notify('ok', `BGM added: ${picked.fileName}`);
  };

  const handleUploadWatermarkImage = async () => {
    const cur = projectRef.current;
    if (!cur) return;
    const picked = await api.pickFile({
      kind: 'image',
      copyToProject: { projectId: cur.id, subfolder: 'images', fileNamePrefix: 'watermark' },
    });
    if (!picked) return;
    updateProject({ watermark: { ...cur.watermark, imagePath: picked.filePath } });
    notify('ok', `Watermark logo attached: ${picked.fileName}`);
  };

  const handleExportVideo = async () => {
    const cur = projectRef.current;
    if (!cur) return;
    setIsExporting(true);
    setExportedVideoUrl(undefined);
    setRenderProgress({
      projectId: cur.id,
      stage: 'preparing',
      percent: 5,
      message: 'Starting Flow Editor FFmpeg render...',
    });
    try {
      const saved = await api.saveProject(cur);
      const res = await api.exportVideo(saved);
      commitProject(res.project);
      setExportedVideoUrl(res.videoUrl);
      notify('ok', `Final video exported: ${res.outputPath}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Export failed';
      setRenderProgress({ projectId: cur.id, stage: 'error', percent: 0, message: msg });
      notify('error', msg);
    } finally {
      setIsExporting(false);
    }
  };

  if (!activeProject) {
    return (
      <div className="studio-shell" style={{ display: 'grid', placeItems: 'center' }}>
        <div style={{ color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>
          Loading Flow Video Studio v2.0...
        </div>
      </div>
    );
  }

  return (
    <div className="studio-shell">
      <TitleBar
        project={activeProject}
        activeTab={activeTab}
        bridgeStatus={bridgeStatus}
        onSelectTab={setActiveTab}
        onOpenProjects={() => setShowProjects(true)}
        onRefreshBridge={async () => {
          const st = await api.getBridgeStatus();
          if (st) setBridgeStatus(st);
        }}
      />

      <main className="studio-main">
        {activeTab === 'storyboard' && (
          <TabStoryboard
            project={activeProject}
            onUpdateProject={updateProject}
            onNotify={notify}
            onNextTab={() => setActiveTab('characters')}
          />
        )}

        {activeTab === 'characters' && (
          <TabCharacters
            project={activeProject}
            bridgeStatus={bridgeStatus}
            logs={logs}
            isRunning={isRunningChars}
            isPaused={isPaused}
            onUpdateProject={updateProject}
            onRunAllCharacters={handleRunAllCharacters}
            onRunSingleCharacter={handleRunSingleCharacter}
            onPauseToggle={handlePauseToggle}
            onStopEngine={handleStopEngine}
            onSaveToLibrary={handleSaveToLibrary}
            onNextTab={() => setActiveTab('engine')}
          />
        )}

        {activeTab === 'library' && (
          <TabLibrary
            libraryChars={libraryChars}
            onImportIntoStory={handleImportLibCharIntoStory}
            onUploadToFlow={handleUploadCharToFlow}
            onDeleteLibraryChar={handleDeleteLibraryChar}
          />
        )}

        {activeTab === 'engine' && (
          <TabVideoEngine
            project={activeProject}
            bridgeStatus={bridgeStatus}
            logs={logs}
            isRunning={isRunningShots}
            isPaused={isPaused}
            onUpdateProject={updateProject}
            onRunAllShots={handleRunAllShots}
            onRunSingleShot={handleRunSingleShot}
            onImportShotClip={handleImportShotClip}
            onChangeFolder={handleChangeFolder}
            onOpenFolder={async () => {
              await api.openPath(activeProject.downloadFolder);
            }}
            onScanFolder={handleScanFolder}
            onPauseToggle={handlePauseToggle}
            onStopEngine={handleStopEngine}
            onOpenEditor={() => setActiveTab('editor')}
          />
        )}

        {activeTab === 'editor' && (
          <TabFlowEditor
            project={activeProject}
            isExporting={isExporting}
            renderProgress={renderProgress}
            exportedVideoUrl={exportedVideoUrl}
            onUpdateProject={updateProject}
            onUploadBgm={handleUploadBgm}
            onUploadWatermarkImage={handleUploadWatermarkImage}
            onImportShotClip={handleImportShotClip}
            onExportVideo={handleExportVideo}
            onOpenExport={async () => {
              if (activeProject.lastExportPath) await api.openPath(activeProject.lastExportPath);
            }}
          />
        )}

        {activeTab === 'hub' && settings && (
          <TabAutomationHub
            bridgeStatus={bridgeStatus}
            settings={settings}
            health={health}
            onRefreshBridge={async () => {
              const st = await api.getBridgeStatus();
              if (st) setBridgeStatus(st);
              notify('info', st?.extensionConnected ? 'Bridge & Chrome Ready!' : 'Waiting for Chrome Extension...');
            }}
            onOpenExtensionFolder={async () => {
              const p = await api.openExtensionFolder();
              if (p) notify('ok', `Opened extension folder: ${p}`);
            }}
            onOpenFlowWebsite={async () => {
              await api.openExternal('https://flow.google.com');
            }}
            onSaveSettings={async (patch) => {
              const saved = await api.saveSettings(patch);
              setSettings(saved);
              notify('ok', 'Automation Hub settings saved.');
            }}
          />
        )}
      </main>

      {showProjects && (
        <ProjectDrawer
          projects={projects}
          activeProjectId={activeProject.id}
          onSelect={(p) => {
            setActiveProject(p);
            setExportedVideoUrl(undefined);
            setRenderProgress(null);
          }}
          onCreate={handleCreateProject}
          onDelete={handleDeleteProject}
          onClose={() => setShowProjects(false)}
        />
      )}

      {toasts.length > 0 && (
        <div className="toast-bar" role="status" aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className={`toast ${t.kind}`}>
              {t.kind === 'ok' && <CheckCircle2 size={16} color="#10b981" />}
              {t.kind === 'error' && <AlertCircle size={16} color="#ef4444" />}
              {t.kind === 'info' && <Info size={16} color="#38bdf8" />}
              <span>{t.message}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
