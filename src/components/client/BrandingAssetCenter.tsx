import { useState } from 'react';

export type BrandCategory = { id: string; label: string };
export type BrandAsset = { id: string; name: string; categoryId: string; version: string; intendedUse: string };
export type BrandProject = { name: string; nextStep: string };
export type AssetCenterProps = {
  brandName: string;
  categories: BrandCategory[];
  approvedAssets: BrandAsset[];
  currentProject?: BrandProject;
  onViewProofs: () => void;
  onUploadFiles: () => void;
  onOpenAsset: (id: string) => void;
};

/** Presentation only. The caller must authenticate the customer and load authorized data. */
export default function BrandingAssetCenter({
  brandName, categories, approvedAssets, currentProject,
  onViewProofs, onUploadFiles, onOpenAsset,
}: AssetCenterProps) {
  const [selected, setSelected] = useState(categories[0]?.id ?? '');
  const assets = approvedAssets.filter((asset) => asset.categoryId === selected);

  return (
    <main className="min-h-screen bg-stone-950 px-4 py-8 text-amber-50 sm:px-8">
      <div className="mx-auto max-w-5xl space-y-5">
        <header className="border-b border-stone-700 pb-4 font-black uppercase tracking-widest">{brandName}</header>
        <section className="rounded-3xl border border-stone-700 bg-stone-900 p-6 sm:p-12">
          <p className="font-bold uppercase tracking-widest text-amber-300">Your brand workspace</p>
          <h1 className="mt-3 text-4xl font-black tracking-tight sm:text-6xl">Branding Asset Center</h1>
          <p className="mt-4 text-stone-300">Your proofs, files, and approved brand assets in one place.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" onClick={onViewProofs} className="min-h-11 rounded-lg bg-amber-300 px-5 font-bold text-stone-950">View proofs</button>
            <button type="button" onClick={onUploadFiles} className="min-h-11 rounded-lg border border-stone-500 px-5 font-bold">Upload brand files</button>
            <a href="#approved-assets" className="inline-flex min-h-11 items-center rounded-lg border border-stone-500 px-5 font-bold">Find approved assets</a>
          </div>
        </section>
        <div className="grid gap-5 md:grid-cols-2">
          <section className="rounded-2xl border border-stone-700 bg-stone-900 p-6">
            <h2 className="text-xl font-bold">Current project</h2>
            {currentProject ? <><h3 className="mt-3 font-bold text-amber-300">{currentProject.name}</h3><p className="mt-2 text-stone-300">{currentProject.nextStep}</p><button type="button" onClick={onViewProofs} className="mt-4 min-h-11 rounded-lg border border-stone-500 px-4 font-bold">View proofs</button></> : <p className="mt-3 text-stone-300">No active projects are available yet.</p>}
          </section>
          <section id="approved-assets" tabIndex={-1} className="rounded-2xl border border-stone-700 bg-stone-900 p-6">
            <h2 className="text-xl font-bold">Approved assets</h2>
            <p className="mt-2 text-stone-300">Choose a collection to find the right files.</p>
            <div className="mt-4 flex flex-wrap gap-2" aria-label="Asset collections">
              {categories.map((category) => <button key={category.id} type="button" aria-pressed={selected === category.id} onClick={() => setSelected(category.id)} className={`min-h-11 rounded-lg border px-3 font-bold ${selected === category.id ? 'border-amber-300 bg-amber-300 text-stone-950' : 'border-stone-500'}`}>{category.label}</button>)}
            </div>
            <div className="mt-4 space-y-2" aria-live="polite">
              {assets.length ? assets.map((asset) => <button key={asset.id} type="button" onClick={() => onOpenAsset(asset.id)} className="block w-full rounded-lg border border-stone-700 p-3 text-left"><span className="block font-bold">{asset.name}</span><span className="block text-sm text-stone-300">{asset.version} · {asset.intendedUse}</span></button>) : <p className="text-stone-300">No approved assets in this collection yet.</p>}
            </div>
          </section>
        </div>
        <details className="rounded-2xl border border-stone-700 bg-stone-900 p-6">
          <summary className="cursor-pointer font-bold">Marketing tools · Optional</summary>
          <p className="mt-3 text-stone-300">No tools are enabled yet.</p>
        </details>
      </div>
    </main>
  );
}
