import { useEffect, useMemo, useState } from 'react';
import type { Recommendation } from '../lib/recommendations';

interface Props {
  recommendations: Recommendation[];
}

const firstRecommendationKey = 'vikbite-first-recommendation';

function randomInitialIndex(items: Recommendation[]): number {
  if (items.length < 2) return 0;
  let previousIndex = -1;
  try {
    const previous = sessionStorage.getItem(firstRecommendationKey);
    previousIndex = items.findIndex((item) => item.id === previous);
  } catch {
    // The browser may disable session storage.
  }
  const index = Math.floor(Math.random() * (items.length - (previousIndex >= 0 ? 1 : 0)));
  return previousIndex >= 0 && index >= previousIndex ? index + 1 : index;
}

export function RecommendationCarousel({ recommendations }: Props) {
  const items = useMemo(() => recommendations.filter((item) => item.visible), [recommendations]);
  const [initialIndex] = useState(() => randomInitialIndex(items));
  const [index, setIndex] = useState(initialIndex);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [documentVisible, setDocumentVisible] = useState(true);
  const paused = hovered || focused || userPaused || !documentVisible;

  useEffect(() => {
    const first = items[initialIndex];
    if (!first) return;
    try { sessionStorage.setItem(firstRecommendationKey, first.id); } catch {}
  }, [items, initialIndex]);

  useEffect(() => {
    if (items.length < 2 || paused) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;
    const timer = window.setInterval(() => setIndex((current) => (current + 1) % items.length), 9000);
    return () => window.clearInterval(timer);
  }, [items.length, paused]);

  useEffect(() => {
    const updateVisibility = () => setDocumentVisible(document.visibilityState === 'visible');
    updateVisibility();
    document.addEventListener('visibilitychange', updateVisibility);
    return () => document.removeEventListener('visibilitychange', updateVisibility);
  }, []);

  if (!items.length) return null;
  const current = items[index % items.length];
  const move = (offset: number) => setIndex((value) => (value + offset + items.length) % items.length);

  return (
    <section
      className="recommendation-carousel"
      aria-label="Recommendations"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false);
      }}
    >
      <div className="recommendation-carousel__top"><span>Recommendations</span><span>{index + 1} / {items.length}</span></div>
      <blockquote className="recommendation-carousel__quote">“{current.text}”</blockquote>
      <div className="recommendation-carousel__bottom">
        <div>
          <strong>{current.authorName}</strong>
          {current.authorRole && <span className="recommendation-carousel__role">{current.authorRole}</span>}
          <a href={current.linkedinUrl} target="_blank" rel="noopener noreferrer">View LinkedIn recommendation<span className="sr-only"> by {current.authorName}</span></a>
        </div>
        {items.length > 1 && <div className="recommendation-carousel__controls">
          <button type="button" aria-label="Previous recommendation" onClick={() => move(-1)}>←</button>
          <button type="button" aria-label="Next recommendation" onClick={() => move(1)}>→</button>
          <button type="button" aria-label={userPaused ? 'Resume automatic rotation' : 'Pause automatic rotation'} onClick={() => setUserPaused((value) => !value)}>{userPaused ? 'Play' : 'Pause'}</button>
        </div>}
      </div>
      <a className="recommendation-carousel__all" href="/recommendations/">See all recommendations</a>
      <style>{`
        .recommendation-carousel { min-height: 260px; display:flex; flex-direction:column; gap:18px; padding:clamp(22px,4vw,36px); border:1px solid var(--line,#d9e3df); border-radius:20px; background:var(--surface,#fff); color:var(--ink,#172b30); }
        .recommendation-carousel__top,.recommendation-carousel__bottom { display:flex; justify-content:space-between; align-items:flex-start; gap:20px; }
        .recommendation-carousel__top { color:var(--muted,#5b6d70); font-size:.86rem; font-weight:650; letter-spacing:.04em; text-transform:uppercase; }
        .recommendation-carousel__quote { margin:0; flex:1; max-height:8.5em; overflow:auto; font-size:clamp(1.05rem,2vw,1.35rem); line-height:1.55; white-space:pre-wrap; }
        .recommendation-carousel__bottom strong,.recommendation-carousel__role,.recommendation-carousel__bottom a { display:block; }
        .recommendation-carousel__role { margin-top:4px; color:var(--muted,#5b6d70); }
        .recommendation-carousel__bottom a { margin-top:9px; color:var(--accent,#087e78); font-weight:650; }
        .recommendation-carousel__controls { display:flex; gap:8px; }
        .recommendation-carousel__controls button { min-width:42px; height:42px; padding:0 12px; border:1px solid var(--line,#d9e3df); border-radius:22px; background:transparent; color:inherit; font:inherit; cursor:pointer; }
        .recommendation-carousel__controls button:focus-visible { outline:3px solid var(--accent,#087e78); outline-offset:3px; }
        .recommendation-carousel__all { color:var(--accent,#087e78); font-weight:650; }
        @media (max-width:520px) { .recommendation-carousel__bottom { flex-direction:column; } .recommendation-carousel__controls { align-self:flex-end; } }
      `}</style>
    </section>
  );
}
