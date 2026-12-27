'use client';

import { useState, useEffect } from 'react';
import Image from 'next/image';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Layers,
  Maximize2,
  X,
} from 'lucide-react';
import type { DiscChapter, ExperimentEntry } from '@/lib/discs';

interface ChapterOverlayProps {
  disc: DiscChapter | null;
  total: number;
  hardwareExploded: number;
  disabled?: boolean;
  onToggleExploded: () => void;
  onClose: () => void;
  onStep: (dir: -1 | 1) => void;
}

const EXP_FILTERS: Array<'All' | ExperimentEntry['category']> = [
  'All',
  'Hardware',
  'Signal & Linux',
  'Code',
];

export default function ChapterOverlay({
  disc,
  total,
  hardwareExploded,
  disabled = false,
  onToggleExploded,
  onClose,
  onStep,
}: ChapterOverlayProps) {
  const [expFilter, setExpFilter] = useState<'All' | ExperimentEntry['category']>('All');
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [prevDiscId, setPrevDiscId] = useState<string | null>(disc?.id ?? null);

  if ((disc?.id ?? null) !== prevDiscId) {
    setPrevDiscId(disc?.id ?? null);
    setExpFilter('All');
    setLightboxOpen(false);
  }

  useEffect(() => {
    if (!disc || disabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightboxOpen) setLightboxOpen(false);
        else onClose();
      } else if (e.key === 'ArrowRight' && !lightboxOpen) {
        onStep(1);
      } else if (e.key === 'ArrowLeft' && !lightboxOpen) {
        onStep(-1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [disc, disabled, lightboxOpen, onClose, onStep]);

  const filteredExperiments =
    disc?.experiments?.filter((item) => expFilter === 'All' || item.category === expFilter) ?? [];

  return (
    <>
      <AnimatePresence mode="wait">
        {disc && (
          <motion.aside
            key={disc.id}
            initial={{ opacity: 0, x: 48, scale: 0.98 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 36, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 260, damping: 28, mass: 0.9 }}
            aria-label={`Chapter ${disc.index}: ${disc.title}`}
            className="fixed inset-x-3 bottom-3 top-[4.8rem] z-30 flex flex-col justify-between md:inset-x-auto md:bottom-6 md:right-6 md:top-[5.25rem] md:w-[min(560px,50vw)]"
          >
            <div className="liquid-glass liquid-glass-strong radius-organic-lg flex h-full flex-col">
              {/* Pinned top navigation row inside sheet */}
              <div className="shrink-0 flex items-center justify-between gap-4 px-6 py-4 md:px-8 md:py-5 border-b border-[var(--hairline)]">
                <button
                  type="button"
                  onClick={onClose}
                  className="liquid-btn px-3.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Archive</span>
                </button>

                <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-[var(--ink-muted)] text-glow">
                  <span>{disc.index}</span>
                  <span aria-hidden="true">/</span>
                  <span>0{total - 1}</span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onStep(-1)}
                    aria-label="Previous disc"
                    className="liquid-btn h-8 w-8 !p-0"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onStep(1)}
                    aria-label="Next disc"
                    className="liquid-btn h-8 w-8 !p-0"
                  >
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Dedicated smooth-scrolling content body */}
              <div className="archive-scroll liquid-glass-scroll flex-1 min-h-0 px-6 pb-8 md:px-8 md:pb-10">

              {/* Chapter Heading & Unboxed Metadata */}
              <div className="mt-6">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--ink-muted)] text-glow">
                  <span className="font-mono tabular-nums text-[var(--accent-bright)] text-glow-accent">
                    Disc {disc.index}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{disc.subtitle}</span>
                  <span aria-hidden="true">·</span>
                  <span>{disc.status}</span>
                </div>

                <h2
                  className="mt-2 font-display text-5xl font-semibold leading-[0.95] tracking-tight text-[var(--ink)] text-glow-strong md:text-6xl"
                  style={{ textWrap: 'balance' }}
                >
                  {disc.title}
                </h2>
              </div>

              {/* Editorial Artwork Plate (with click-to-lightbox) */}
              {disc.editorialImage && (
                <figure className="mt-6">
                  <button
                    type="button"
                    onClick={() => setLightboxOpen(true)}
                    className="group relative block w-full overflow-hidden radius-organic-md border border-[var(--hairline)] bg-black/50 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-bright)]"
                  >
                    <Image
                      src={disc.editorialImage}
                      alt={disc.editorialImageAlt ?? disc.title}
                      width={1280}
                      height={720}
                      referrerPolicy="no-referrer"
                      className="aspect-[16/9] w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                    <span className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1 text-xs font-medium text-white transition-colors group-hover:bg-[var(--accent)]">
                      <Maximize2 className="h-3 w-3" aria-hidden="true" />
                      View Plate
                    </span>
                  </button>
                  {disc.editorialCaption && (
                    <figcaption className="mt-2.5 text-xs text-[var(--ink-subtle)]">
                      {disc.editorialCaption}
                    </figcaption>
                  )}
                </figure>
              )}

              {/* Narrative Prose */}
              <div className="mt-6 space-y-3.5 text-[15px] leading-relaxed text-[var(--ink-muted)] text-glow max-w-[62ch]">
                {disc.paragraphs.map((p, i) => (
                  <p key={i}>{p}</p>
                ))}
              </div>

              {/* DISC 01 interactive 3D exploded hardware view control */}
              {disc.id === 'machine' && (
                <div className="mt-6 flex items-center justify-between gap-4 border-y border-[var(--hairline)] py-3.5">
                  <div>
                    <p className="text-sm font-medium text-[var(--ink)]">
                      Exploded 3D hardware view
                    </p>
                    <p className="text-xs text-[var(--ink-subtle)]">
                      Separates the six confirmed desktop components on stage
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onToggleExploded}
                    className="liquid-btn px-4 py-2 text-xs font-medium whitespace-nowrap shrink-0"
                  >
                    <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{hardwareExploded > 0.5 ? 'Assemble' : 'Explode'}</span>
                  </button>
                </div>
              )}

              {/* Confirmed Hardware Specifications Table (ZERO unlisted specs) */}
              {disc.specs && disc.specs.length > 0 && (
                <section className="mt-6">
                  <h3 className="text-xs font-medium text-[var(--ink-subtle)]">
                    Confirmed Specifications
                  </h3>
                  <dl className="mt-3 divide-y divide-[var(--hairline)] border-t border-b border-[var(--hairline)]">
                    {disc.specs.map((row) => (
                      <div
                        key={row.part}
                        className="flex flex-wrap items-baseline justify-between gap-3 py-3"
                      >
                        <dt className="text-xs font-mono text-[var(--ink-subtle)]">
                          {row.part}
                        </dt>
                        <dd className="text-sm font-medium text-[var(--ink)] text-glow font-mono tabular-nums text-right">
                          {row.value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>
              )}

              {/* Unit 01 Software & Interests */}
              {disc.softwareInterests && disc.softwareInterests.length > 0 && (
                <section className="mt-6">
                  <h3 className="text-xs font-medium text-[var(--ink-subtle)]">
                    Software & Focus Areas
                  </h3>
                  <ul className="mt-3 grid grid-cols-1 gap-y-2.5 sm:grid-cols-2 sm:gap-x-4 text-sm text-[var(--ink)]">
                    {disc.softwareInterests.map((item) => (
                      <li key={item} className="border-b border-[var(--hairline)] pb-2">
                        {item}
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* Highlights list */}
              {disc.highlights && disc.highlights.length > 0 && (
                <section className="mt-6">
                  <h3 className="text-xs font-medium text-[var(--ink-subtle)]">
                    Notes
                  </h3>
                  <ul className="mt-3 space-y-2.5 text-sm text-[var(--ink)]">
                    {disc.highlights.map((h) => (
                      <li key={h} className="border-b border-[var(--hairline)] pb-2.5">
                        {h}
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* DISC 07 Filterable Experiments */}
              {disc.experiments && disc.experiments.length > 0 && (
                <section className="mt-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-xs font-medium text-[var(--ink-subtle)]">
                      Active Log
                    </h3>
                    <div
                      className="flex flex-wrap items-center gap-1 rounded-2xl bg-black/35 p-1 border border-[var(--hairline)]"
                      role="tablist"
                      aria-label="Filter experiments"
                    >
                      {EXP_FILTERS.map((cat) => {
                        const active = expFilter === cat;
                        return (
                          <button
                            key={cat}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => setExpFilter(cat)}
                            className={`px-2.5 py-1 text-xs font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                              active
                                ? 'bg-[var(--accent)] text-white'
                                : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                            }`}
                          >
                            {cat}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="mt-3 divide-y divide-[var(--hairline)] border-t border-b border-[var(--hairline)]">
                    {filteredExperiments.map((exp) => (
                      <div key={exp.id} className="py-3.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-sm font-medium text-[var(--ink)]">{exp.title}</span>
                          <span className="text-xs text-[var(--accent-bright)]">
                            {exp.category} · {exp.state}
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-[var(--ink-muted)]">
                          {exp.note}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* DISC 08 Future Roadmap */}
              {disc.futureItems && disc.futureItems.length > 0 && (
                <section className="mt-6">
                  <h3 className="text-xs font-medium text-[var(--ink-subtle)]">
                    Living Roadmap
                  </h3>
                  <div className="mt-3 divide-y divide-[var(--hairline)] border-t border-b border-[var(--hairline)]">
                    {disc.futureItems.map((item) => (
                      <div key={item.name} className="py-3.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-display text-2xl font-medium text-[var(--ink)] text-glow-strong">
                            {item.name}
                          </span>
                          <span className="text-xs text-[var(--accent-bright)] text-glow-accent">{item.state}</span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-[var(--ink-muted)]">
                          {item.focus}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Footer tip inside overlay */}
              <div className="mt-8 pt-4 border-t border-[var(--hairline)] flex items-center justify-between text-xs text-[var(--ink-subtle)]">
                <span>Drag the optical disc to spin</span>
                <span className="font-mono">← / → · Esc</span>
              </div>
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Fullscreen Media Lightbox */}
      <AnimatePresence>
        {lightboxOpen && disc?.editorialImage && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            onClick={() => setLightboxOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/92 p-4 md:p-10"
            role="dialog"
            aria-modal="true"
            aria-label={`${disc.title} artwork plate`}
          >
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              aria-label="Close lightbox"
              className="liquid-btn fixed right-5 top-5 h-10 w-10 !p-0 z-10"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
            <motion.figure
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 280, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
              className="max-w-5xl w-full"
            >
              <Image
                src={disc.editorialImage}
                alt={disc.editorialImageAlt ?? disc.title}
                width={1600}
                height={900}
                referrerPolicy="no-referrer"
                className="w-full h-auto max-h-[82svh] object-contain radius-organic-md border border-[var(--hairline)]"
              />
              <figcaption className="mt-3 flex items-center justify-between gap-4 text-xs text-[var(--ink-muted)]">
                <span>{disc.editorialCaption ?? disc.title}</span>
                <span className="font-mono tabular-nums">Disc {disc.index}</span>
              </figcaption>
            </motion.figure>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
