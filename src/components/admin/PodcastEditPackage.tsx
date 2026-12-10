import { useState } from 'react';
import { Button } from '@/components/ui/button';

const coldOpen = {
  label: 'Cold open',
  instruction: 'Pull one real, standout moment from this episode. Put that short clip first, before any show title or logo, then cut into the episode.',
};

const templates = [
  { id: 'free', label: 'Free resource', script: 'If you want to try this yourself, grab [free resource] at [link].' },
  { id: 'paid', label: 'Paid offer', script: 'If you want help with [specific outcome], take a look at [paid offer] at [link].' },
] as const;

export function podcastEditBrief(episodeTitle: string, choice: (typeof templates)[number]['id']) {
  const cta = templates.find((entry) => entry.id === choice) ?? templates[0];
  return [
    'Episode: ' + episodeTitle,
    'Editing package: one cold open + one end call to action',
    'Front: ' + coldOpen.instruction,
    'Back (' + cta.label + '): ' + cta.script,
    'Replace the placeholders and verify the destination before release. Confirm the package price separately.',
  ].join('\n');
}

export function PodcastEditPackage({ episodeTitle }: { episodeTitle: string }) {
  const [choice, setChoice] = useState<(typeof templates)[number]['id']>('free');
  const [copyStatus, setCopyStatus] = useState('');
  const brief = podcastEditBrief(episodeTitle, choice);

  async function copyBrief() {
    try {
      await navigator.clipboard.writeText(brief);
      setCopyStatus('Edit brief copied.');
    } catch {
      setCopyStatus('Clipboard unavailable. Copy the brief from the text box.');
    }
  }

  return (
    <details className="my-3 rounded-md border border-slate-200 bg-white p-3">
      <summary className="cursor-pointer text-sm font-semibold text-slate-950">Intro &amp; callout edit package</summary>
      <div className="mt-2 space-y-3 text-sm text-slate-700">
        <p>Two clips, one package: open with the best moment, then close with one next step. Confirm the package price separately.</p>
        <p><strong>Front · {coldOpen.label}:</strong> {coldOpen.instruction}</p>
        <fieldset className="space-y-2">
          <legend className="font-semibold">Back · End call to action</legend>
          {templates.map((entry) => (
            <label key={entry.id} className="flex cursor-pointer gap-2">
              <input
                type="radio"
                checked={entry.id === choice}
                onChange={() => { setChoice(entry.id); setCopyStatus(''); }}
              />
              {entry.label}
            </label>
          ))}
        </fieldset>
        <p>These are templates. Copy the brief to edit or save elsewhere; this panel doesn’t create clips or save the choice.</p>
        <textarea
          aria-label="Editing package brief"
          className="min-h-36 w-full rounded border border-slate-300 p-2"
          readOnly
          value={brief}
        />
        <Button type="button" variant="outline" size="sm" onClick={copyBrief}>Copy edit brief</Button>
        {copyStatus && <p role="status">{copyStatus}</p>}
      </div>
    </details>
  );
}
