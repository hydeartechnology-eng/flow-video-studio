import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import type {
  AppSettings,
  RenderProgressEvent,
  StoryProject,
  StudioStage,
  SystemHealth,
  TtsVoiceOption,
} from './shared/types';
import { getStudioApi } from './lib/studioApi';
import { TitleBar } from './components/TitleBar';
import { StageStory } from './components/StageStory';
import { StageCharacters } from './components/StageCharacters';
import { StageScenes } from './components/StageScenes';
import { StageAudio } from './components/StageAudio';
import { StageExport } from './components/StageExport';
import { SettingsModal } from './components/SettingsModal';
import { ProjectDrawer } from './components/ProjectDrawer';

interface ToastItem {
  id: number;
  kind: 'ok' | 'error' | 'info';
  message: string;
}

export default function App() {
  const api = getStudioApi();

  const [projects, setProjects] = useState<StoryProject[]>([]);
  const [activeProject, setActiveProject] = useState<StoryProject | null>(null);
  const [activeStage, setActiveStage] = useState<StudioStage>('story');
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [voices, setVoices] = useState<TtsVoiceOption[]>([]);

  const [showSettings, setShowSettings] = useState(false);
  const [showProjects, setShowProjects] = useState(false);

  const [isGeneratingStory, setIsGeneratingStory] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [renderProgress, setRenderProgress] = useState<RenderProgressEvent | null>(null);
  const [renderLogs, setRenderLogs] = useState<string[]>([]);
  const [exportedVideoUrl, setExportedVideoUrl] = useState<string | undefined>(undefined);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const saveTimerRef = useRef<number | null>(null);
  const projectRef = useRef<StoryProject | null>(null);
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

  // Bootstrap studio state
  useEffect(() => {
    let mounted = true;
    (async () => {
      const [h, s, v, list] = await Promise.all([
        api.getHealth(),
        api.getSettings(),
        api.getVoices(),
        api.listProjects(),
      ]);
      if (!mounted) return;
      setHealth(h);
      setSettings(s);
      setVoices(v);

      if (list.length > 0) {
        setProjects(list);
        setActiveProject(list[0]);
      } else {
        const fresh = await api.createProject('My First Story');
        if (!mounted) return;
        setProjects([fresh]);
        setActiveProject(fresh);
      }
    })();

    const offRender = api.onRenderProgress((evt) => {
      setRenderProgress(evt);
      if (evt.logLine) {
        setRenderLogs((prev) => [...prev.slice(-40), evt.logLine!]);
      }
    });

    const offScene = api.onSceneProgress((evt) => {
      setActiveProject((prev) => {
        if (!prev || prev.id !== evt.projectId) return prev;
        return {
          ...prev,
          scenes: prev.scenes.map((s) =>
            s.id === evt.sceneId
              ? {
                  ...s,
                  progress: evt.progress,
                  videoStatus: evt.progress >= 90 ? 'downloading' : 'generating',
                }
              : s
          ),
        };
      });
    });

    return () => {
      mounted = false;
      offRender();
      offScene();
    };
  }, [api]);

  const persistProjectDebounced = useCallback(
    (next: StoryProject) => {
      setActiveProject(next);
      setProjects((prev) => prev.map((p) => (p.id === next.id ? next : p)));
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => {
        api.saveProject(next).catch(() => {});
      }, 300);
    },
    [api]
  );

  const updateProject = useCallback(
    (patch: Partial<StoryProject>) => {
      const cur = projectRef.current;
      if (!cur) return;
      persistProjectDebounced({ ...cur, ...patch });
    },
    [persistProjectDebounced]
  );

  const handleCreateProject = async (name: string) => {
    const created = await api.createProject(name);
    setProjects((prev) => [created, ...prev]);
    setActiveProject(created);
    setActiveStage('story');
    setExportedVideoUrl(undefined);
    setRenderProgress(null);
    notify('ok', `Created project "${created.name}"`);
  };

  const handleDeleteProject = async (projectId: string) => {
    await api.deleteProject(projectId);
    const remaining = projects.filter((p) => p.id !== projectId);
    setProjects(remaining);
    if (activeProject?.id === projectId && remaining[0]) {
      setActiveProject(remaining[0]);
    }
    notify('info', 'Project deleted.');
  };

  // Stage 1: Generate Story + Locked Characters + Scenes
  const handleGenerateStory = async () => {
    const cur = projectRef.current;
    if (!cur) return;
    if (!cur.topic.trim()) {
      notify('error', 'Pehle apna story idea ya topic likho!');
      return;
    }
    setIsGeneratingStory(true);
    try {
      const res = await api.generateStory({
        topic: cur.topic,
        language: cur.language,
        style: cur.style,
        aspectRatio: cur.aspectRatio,
        sceneCount: cur.targetSceneCount,
        sceneDuration: cur.defaultSceneDuration,
      });

      const next: StoryProject = {
        ...cur,
        name: res.name || cur.name,
        logline: res.logline,
        styleBible: res.styleBible,
        characters: res.characters.map((c) => ({ ...c, status: 'idle' })),
        scenes: res.scenes.map((s) => ({
          ...s,
          videoStatus: 'idle',
          audioStatus: 'idle',
          progress: 0,
        })),
        exportConfig: {
          ...cur.exportConfig,
          outputFileName: `${(res.name || 'story').toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 32)}.mp4`,
        },
      };

      const saved = await api.saveProject(next);
      setActiveProject(saved);
      setProjects((prev) => prev.map((p) => (p.id === saved.id ? saved : p)));
      notify(
        'ok',
        res.usedMock
          ? 'Demo Story & Locked Characters ready! (Add Gemini API key in Settings for live AI generation)'
          : `Generated ${saved.scenes.length} scenes & ${saved.characters.length} locked characters!`
      );
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Story generation failed.');
    } finally {
      setIsGeneratingStory(false);
    }
  };

  // Stage 2: Character Reference Portrait
  const handleGeneratePortrait = async (charId: string) => {
    const cur = projectRef.current;
    if (!cur) return;
    const char = cur.characters.find((c) => c.id === charId);
    if (!char) return;

    updateProject({
      characters: cur.characters.map((c) =>
        c.id === charId ? { ...c, status: 'generating', error: undefined } : c
      ),
    });

    try {
      const res = await api.generateCharacterPortrait({
        projectId: cur.id,
        character: char,
        style: cur.style,
        styleBible: cur.styleBible,
      });
      const latest = projectRef.current;
      if (!latest) return;
      const updated: StoryProject = {
        ...latest,
        characters: latest.characters.map((c) =>
          c.id === charId
            ? {
                ...c,
                referenceImagePath: res.referenceImagePath,
                referenceImageUrl: res.referenceImageUrl,
                status: 'ready',
                error: undefined,
              }
            : c
        ),
      };
      const saved = await api.saveProject(updated);
      setActiveProject(saved);
      notify('ok', `Reference sheet locked for ${char.name}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Portrait generation failed';
      const latest = projectRef.current;
      if (latest) {
        updateProject({
          characters: latest.characters.map((c) =>
            c.id === charId ? { ...c, status: 'error', error: msg } : c
          ),
        });
      }
      notify('error', msg);
    }
  };

  const handleUploadPortrait = async (charId: string) => {
    const cur = projectRef.current;
    if (!cur) return;
    const picked = await api.pickFile({
      kind: 'image',
      copyToProject: { projectId: cur.id, subfolder: 'characters', fileNamePrefix: charId },
    });
    if (!picked) return;
    const updated: StoryProject = {
      ...cur,
      characters: cur.characters.map((c) =>
        c.id === charId
          ? {
              ...c,
              referenceImagePath: picked.filePath,
              referenceImageUrl: picked.fileUrl,
              status: 'ready',
              error: undefined,
            }
          : c
      ),
    };
    const saved = await api.saveProject(updated);
    setActiveProject(saved);
    notify('ok', 'Character reference image attached.');
  };

  const handleGenerateAllPortraits = async () => {
    const cur = projectRef.current;
    if (!cur) return;
    for (const c of cur.characters) {
      await handleGeneratePortrait(c.id);
    }
  };

  // Stage 3: Scene Video Generation & Download
  const handleGenerateClip = async (sceneId: string, demoMode = false) => {
    const cur = projectRef.current;
    if (!cur) return;

    updateProject({
      scenes: cur.scenes.map((s) =>
        s.id === sceneId ? { ...s, videoStatus: 'generating', progress: 8, error: undefined } : s
      ),
    });

    try {
      const res = await api.generateSceneClip({
        project: projectRef.current || cur,
        sceneId,
        demoMode,
      });
      const latest = projectRef.current;
      if (!latest) return;
      const updated: StoryProject = {
        ...latest,
        scenes: latest.scenes.map((s) =>
          s.id === sceneId
            ? {
                ...s,
                videoPath: res.videoPath ?? s.videoPath,
                videoUrl: res.videoUrl ?? s.videoUrl,
                imagePath: res.imagePath ?? s.imagePath,
                imageUrl: res.imageUrl ?? s.imageUrl,
                videoStatus: 'ready',
                progress: 100,
                error: undefined,
              }
            : s
        ),
      };
      const saved = await api.saveProject(updated);
      setActiveProject(saved);
      notify('ok', demoMode ? 'Demo clip synthesized!' : 'Clip generated and downloaded!');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Clip generation failed';
      const latest = projectRef.current;
      if (latest) {
        updateProject({
          scenes: latest.scenes.map((s) =>
            s.id === sceneId ? { ...s, videoStatus: 'error', progress: 0, error: msg } : s
          ),
        });
      }
      notify('error', msg);
    }
  };

  const handleGenerateAllClips = async (demoMode = false) => {
    const cur = projectRef.current;
    if (!cur) return;
    for (const s of cur.scenes) {
      await handleGenerateClip(s.id, demoMode);
    }
  };

  const handleImportClip = async (sceneId: string) => {
    const cur = projectRef.current;
    if (!cur) return;
    const picked = await api.pickFile({
      kind: 'video',
      copyToProject: { projectId: cur.id, subfolder: 'clips', fileNamePrefix: sceneId },
    });
    if (!picked) return;
    const isImage = /\.(png|jpe?g|webp)$/i.test(picked.fileName);
    const updated: StoryProject = {
      ...cur,
      scenes: cur.scenes.map((s) =>
        s.id === sceneId
          ? {
              ...s,
              ...(isImage
                ? { imagePath: picked.filePath, imageUrl: picked.fileUrl, videoPath: undefined, videoUrl: undefined }
                : { videoPath: picked.filePath, videoUrl: picked.fileUrl }),
              videoStatus: 'ready',
              progress: 100,
              error: undefined,
            }
          : s
      ),
    };
    const saved = await api.saveProject(updated);
    setActiveProject(saved);
    notify('ok', `Imported ${picked.fileName}`);
  };

  // Stage 4: Voiceover & BGM
  const handleGenerateVoiceover = async (sceneId: string) => {
    const cur = projectRef.current;
    if (!cur) return;
    const scene = cur.scenes.find((s) => s.id === sceneId);
    if (!scene) return;

    updateProject({
      scenes: cur.scenes.map((s) => (s.id === sceneId ? { ...s, audioStatus: 'generating' } : s)),
    });

    try {
      const res = await api.generateVoiceover({
        projectId: cur.id,
        scene,
        voiceId: cur.audio.voiceId,
        rate: cur.audio.rate,
        pitch: cur.audio.pitch,
      });
      const latest = projectRef.current;
      if (!latest) return;
      const updated: StoryProject = {
        ...latest,
        scenes: latest.scenes.map((s) =>
          s.id === sceneId
            ? {
                ...s,
                audioPath: res.audioPath,
                audioUrl: res.audioUrl,
                audioDurationSec: res.audioDurationSec,
                audioStatus: 'ready',
              }
            : s
        ),
      };
      const saved = await api.saveProject(updated);
      setActiveProject(saved);
    } catch (err) {
      const latest = projectRef.current;
      if (latest) {
        updateProject({
          scenes: latest.scenes.map((s) =>
            s.id === sceneId ? { ...s, audioStatus: 'error' } : s
          ),
        });
      }
      notify('error', err instanceof Error ? err.message : 'Voiceover synthesis failed');
    }
  };

  const handleGenerateAllVoiceovers = async () => {
    const cur = projectRef.current;
    if (!cur) return;
    for (const s of cur.scenes) {
      await handleGenerateVoiceover(s.id);
    }
    notify('ok', 'All scene voiceovers generated!');
  };

  const handleUploadBgm = async () => {
    const cur = projectRef.current;
    if (!cur) return;
    const picked = await api.pickFile({
      kind: 'audio',
      copyToProject: { projectId: cur.id, subfolder: 'audio', fileNamePrefix: 'bgm' },
    });
    if (!picked) return;
    updateProject({
      audio: { ...cur.audio, bgmPath: picked.filePath, bgmName: picked.fileName },
    });
    notify('ok', `Background music attached: ${picked.fileName}`);
  };

  // Stage 5: Final FFmpeg Export
  const handlePickWatermarkImage = async () => {
    const cur = projectRef.current;
    if (!cur) return;
    const picked = await api.pickFile({
      kind: 'image',
      copyToProject: { projectId: cur.id, subfolder: 'images', fileNamePrefix: 'watermark' },
    });
    if (!picked) return;
    updateProject({
      exportConfig: { ...cur.exportConfig, watermarkImagePath: picked.filePath },
    });
  };

  const handleExportVideo = async () => {
    const cur = projectRef.current;
    if (!cur) return;
    setIsExporting(true);
    setRenderLogs([]);
    setExportedVideoUrl(undefined);
    setRenderProgress({
      projectId: cur.id,
      stage: 'preparing',
      percent: 4,
      message: 'Starting FFmpeg export pipeline...',
    });

    try {
      const savedFirst = await api.saveProject(cur);
      const res = await api.exportVideo(savedFirst);
      setActiveProject(res.project);
      setExportedVideoUrl(res.videoUrl);
      notify('ok', `Final video exported: ${res.outputPath}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Export failed';
      setRenderProgress({
        projectId: cur.id,
        stage: 'error',
        percent: 0,
        message: msg,
      });
      notify('error', msg);
    } finally {
      setIsExporting(false);
    }
  };

  const handleRevealExport = async () => {
    if (activeProject?.lastExportPath) {
      await api.revealPath(activeProject.lastExportPath);
    }
  };

  if (!activeProject) {
    return (
      <div className="studio-shell" style={{ display: 'grid', placeItems: 'center' }}>
        <div style={{ color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>
          Loading Flow Video Studio...
        </div>
      </div>
    );
  }

  const hasApiKey = Boolean(settings?.geminiApiKey?.trim() || settings?.falApiKey?.trim());

  return (
    <div className="studio-shell">
      <TitleBar
        project={activeProject}
        activeStage={activeStage}
        onSelectStage={setActiveStage}
        onOpenProjects={() => setShowProjects(true)}
        onOpenSettings={() => setShowSettings(true)}
        hasApiKey={hasApiKey}
        health={health}
      />

      <main className="studio-main">
        {activeStage === 'story' && (
          <StageStory
            project={activeProject}
            isGenerating={isGeneratingStory}
            onUpdateProject={updateProject}
            onGenerateStory={handleGenerateStory}
            onNextStage={() => setActiveStage('characters')}
          />
        )}

        {activeStage === 'characters' && (
          <StageCharacters
            project={activeProject}
            onUpdateProject={updateProject}
            onGeneratePortrait={handleGeneratePortrait}
            onUploadPortrait={handleUploadPortrait}
            onGenerateAllPortraits={handleGenerateAllPortraits}
            onNextStage={() => setActiveStage('scenes')}
          />
        )}

        {activeStage === 'scenes' && (
          <StageScenes
            project={activeProject}
            onUpdateProject={updateProject}
            onGenerateClip={handleGenerateClip}
            onGenerateAllClips={handleGenerateAllClips}
            onImportClip={handleImportClip}
            onNextStage={() => setActiveStage('audio')}
          />
        )}

        {activeStage === 'audio' && (
          <StageAudio
            project={activeProject}
            voices={voices}
            onUpdateProject={updateProject}
            onGenerateVoiceover={handleGenerateVoiceover}
            onGenerateAllVoiceovers={handleGenerateAllVoiceovers}
            onUploadBgm={handleUploadBgm}
            onNextStage={() => setActiveStage('export')}
          />
        )}

        {activeStage === 'export' && (
          <StageExport
            project={activeProject}
            isExporting={isExporting}
            renderProgress={renderProgress}
            renderLogs={renderLogs}
            exportedVideoUrl={exportedVideoUrl}
            onUpdateProject={updateProject}
            onPickWatermarkImage={handlePickWatermarkImage}
            onExportVideo={handleExportVideo}
            onRevealExport={handleRevealExport}
          />
        )}
      </main>

      {showSettings && settings && (
        <SettingsModal
          settings={settings}
          health={health}
          onSave={(saved) => {
            setSettings(saved);
            notify('ok', 'Studio API settings saved.');
          }}
          onClose={() => setShowSettings(false)}
        />
      )}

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
