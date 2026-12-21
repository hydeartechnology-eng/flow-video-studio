import {
  CheckCircle2,
  Plus,
  Trash2,
  UploadCloud,
  UserRound,
  Volume2,
} from 'lucide-react';
import type { FlowCharacter } from '../shared/types';

interface TabLibraryProps {
  libraryChars: FlowCharacter[];
  onImportIntoStory: (char: FlowCharacter) => void;
  onUploadToFlow: (char: FlowCharacter) => Promise<void>;
  onDeleteLibraryChar: (idOrName: string) => Promise<void>;
}

export function TabLibrary({
  libraryChars,
  onImportIntoStory,
  onUploadToFlow,
  onDeleteLibraryChar,
}: TabLibraryProps) {
  return (
    <div className="stage-scroll">
      <div className="stage-container">
        <div className="stage-header">
          <div>
            <h1 className="stage-heading">Global Character Library & Flow Uploader</h1>
            <p className="stage-sub">
              Ek baar banaye gaye characters yahan permanently saved rehte hain — kisi bhi nayi story mein 1 click mein reuse karo ya active Google Flow project mein re-upload karo.
            </p>
          </div>
          <span className="badge badge-gold">{libraryChars.length} Saved Characters</span>
        </div>

        {libraryChars.length === 0 ? (
          <div className="empty-state">
            <UserRound size={36} color="#f59e0b" />
            <h3>Global Library Empty</h3>
            <p style={{ maxWidth: 460, margin: '0 auto', fontSize: 13.5 }}>
              Tab 2 (Character Diffusion Studio) mein characters create karo ya <strong>Save to Global Library</strong> par click karo — woh sab yahan reuse ke liye save ho jayenge.
            </p>
          </div>
        ) : (
          <div className="char-grid">
            {libraryChars.map((c) => (
              <article key={c.id} className="char-card">
                <div className="char-card-head">
                  <div className="char-portrait-box">
                    {c.bodySheetUrl || c.portraitUrl ? (
                      <img src={c.bodySheetUrl || c.portraitUrl} alt={c.name} />
                    ) : (
                      <div className="char-portrait-empty">
                        <UserRound size={26} />
                        <span>{c.isNarrator ? 'Narrator' : 'Cached JSON'}</span>
                      </div>
                    )}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <strong style={{ fontSize: 15.5, fontFamily: 'var(--font-display)' }}>{c.name}</strong>
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs"
                        onClick={() => onDeleteLibraryChar(c.id)}
                      >
                        <Trash2 size={14} color="#ef4444" />
                      </button>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                      <span className="badge badge-info">
                        <Volume2 size={10} /> {c.voice}
                      </span>
                      {c.portraitCached && (
                        <span className="badge badge-ok">
                          <CheckCircle2 size={10} /> Portrait Cached
                        </span>
                      )}
                      {c.bodyCached && (
                        <span className="badge badge-ok">
                          <CheckCircle2 size={10} /> 4-View Body
                        </span>
                      )}
                    </div>
                    <p style={{ margin: '0 0 10px', fontSize: 12.5, color: 'var(--text-secondary)' }}>
                      {c.description}
                    </p>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-xs"
                        onClick={() => onImportIntoStory(c)}
                      >
                        <Plus size={12} />
                        <span>Add to Current Story</span>
                      </button>
                      {!c.isNarrator && (
                        <button
                          type="button"
                          className="btn btn-primary btn-xs"
                          onClick={() => onUploadToFlow(c)}
                        >
                          <UploadCloud size={12} />
                          <span>Upload to Google Flow</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
