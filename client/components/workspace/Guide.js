'use client';

import { useEffect, useEffectEvent, useLayoutEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { PARTS } from '@/lib/guide';

const GUIDE_KEY = 'office-guide'; // For each person who gets the guide, the steps they have seen.
const PAUSE = 700; // Time for what a click opens, before the next step comes.
const HELP = 'Show the guide for this page';

const readSeen = () => JSON.parse(localStorage.getItem(GUIDE_KEY)) ?? {};
const named = (name) => `[data-guide="${name}"]`;

// The data-guide names of everything on the page. It looks again after every change and before the browser paints,
// so the bubble never points at something that is gone.
function useNames() {
  const [names, setNames] = useState([]);
  useEffect(() => {
    let last = '';
    function look() {
      const there = [...document.querySelectorAll('[data-guide]')]
        .filter((element) => element.checkVisibility() && !element.closest('[inert]'))
        .map((element) => element.dataset.guide);
      if (there.join() === last) return;
      last = there.join();
      flushSync(() => setNames(there));
    }
    const first = requestAnimationFrame(look);
    const observer = new MutationObserver(look);
    observer.observe(document.body, { attributes: true, childList: true, subtree: true });
    window.addEventListener('resize', look);
    return () => {
      cancelAnimationFrame(first);
      observer.disconnect();
      window.removeEventListener('resize', look);
    };
  }, []);
  return names;
}

// Explains the page to someone new, one thing at a time and each of them once. The ? button does it again for anyone.
export default function Guide({ memberId, isNew }) {
  const names = useNames();
  const [saved, setSaved] = useState(() => memberId && readSeen()[memberId]);
  const [asked, setAsked] = useState([]);
  const [paused, setPaused] = useState(null); // The part that goes on in a moment.

  const seen = saved ?? (isNew ? [] : null);
  const isPending = ({ at }) => asked.includes(at) || Boolean(seen && !seen.includes(at));
  const stepsHere = ({ place, steps }) => (
    !place || names.includes(place) ? steps.filter(({ at }) => names.includes(at)) : []
  );
  const part = PARTS.findLast((item) => stepsHere(item).some(isPending));
  const steps = part ? stepsHere(part) : [];
  const step = part === paused ? undefined : steps.find(isPending);
  const position = steps.indexOf(step) + 1;
  const more = steps.slice(position).some(isPending);

  function save(list) {
    localStorage.setItem(GUIDE_KEY, JSON.stringify({ ...readSeen(), [memberId]: list }));
    setSaved(list);
  }

  function finish(done) {
    const ids = done.map(({ at }) => at);
    setAsked(asked.filter((at) => !ids.includes(at)));
    if (seen) save([...new Set([...seen, ...ids])]);
  }

  // Someone who starts as new keeps the guide after their first message.
  const keep = useEffectEvent(() => { if (!saved) save([]); });
  useEffect(() => { if (isNew) keep(); }, [isNew]);

  useLayoutEffect(() => {
    if (step && !step.wait) document.querySelector(named(step.at))?.scrollIntoView({ block: 'nearest' });
  }, [step]);

  // Using the thing itself counts as Next.
  const onClick = useEffectEvent(({ target }) => {
    if (!step || !target.closest(named(step.at))) return;
    finish([step]);
    setPaused(part);
  });
  useEffect(() => {
    const listener = (event) => onClick(event);
    document.addEventListener('click', listener, true);
    return () => document.removeEventListener('click', listener, true);
  }, []);
  useEffect(() => {
    if (!paused) return;
    const timer = setTimeout(() => setPaused(null), PAUSE);
    return () => clearTimeout(timer);
  }, [paused]);

  return (
    <>
      <button type="button" className="theme-toggle guide-help" title={HELP} aria-label={HELP} data-guide="help"
        onClick={() => setAsked(PARTS.flatMap(stepsHere).map(({ at }) => at))}>?</button>
      <div className="guide-place" aria-live="polite">
        {step && (
          <>
            {/* The hidden bar stays open while something in it is explained. */}
            <style>
              {`${named(step.at)} { anchor-name: --guide; }
              .workspace-rail:has(${named(step.at)}) { --shown: 1; --wait: 0s; }`}
            </style>
            <div key={step.at} className="guide-ring" />
            <div className="guide-arrow" data-side={step.side} />
            <section className="guide" data-side={step.side} aria-label="Guide">
              <strong>{step.title}</strong>
              {step.text && <p>{step.text}</p>}
              {step.list && <ul>{step.list.map(([name, text]) => <li key={name}><b>{name}:</b> {text}</li>)}</ul>}
              <div className="guide-buttons">
                {steps.length > 1 && <span>{position} of {steps.length}</span>}
                {more && <button type="button" onClick={() => finish(steps)}>Skip</button>}
                <button type="button" className="guide-next" onClick={() => finish([step])}>{more ? 'Next' : 'Got it'}</button>
              </div>
            </section>
          </>
        )}
      </div>
    </>
  );
}
