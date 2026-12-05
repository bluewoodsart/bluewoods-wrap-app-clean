import { Link } from 'react-router-dom';

const action = 'inline-flex min-h-11 items-center rounded-lg bg-amber-300 px-4 py-2 font-bold text-slate-950 hover:bg-amber-200';

export default function PhillyBrandWorkspace() {
  return <main className="mx-auto max-w-5xl space-y-5 text-slate-900">
    <Link to="/admin?tab=projects" className="inline-block font-semibold text-slate-700 underline">Back to My Projects</Link>
    <header className="rounded-2xl bg-slate-950 p-6 text-white sm:p-9">
      <p className="font-bold uppercase tracking-widest text-amber-300">BWB owner workspace</p>
      <h1 className="mt-2 text-3xl font-black sm:text-4xl">Philly Me Up</h1>
      <p className="mt-2 max-w-2xl text-slate-300">Colorado truck proofs and a starting point for the Cheesesteak Lounge brand.</p>
    </header>
    <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
      <h2 className="text-lg font-bold">Start with the existing BWB quote</h2>
      <p className="mt-2">Open Quote Requests and search for <strong>SW-20260825-4U76WY</strong>. Use that record for the saved proofs, file uploads, and customer proof delivery.</p>
      <Link className={`${action} mt-4`} to="/admin?tab=quotes">Open Quote Requests</Link>
    </section>
    <div className="grid gap-5 md:grid-cols-2">
      <section className="rounded-2xl border bg-white p-5">
        <h2 className="text-xl font-bold">Truck wrap direction</h2>
        <p className="mt-3">Feature cheesesteaks and food prominently, with water ice secondary. Requested wording: <strong>Philly Me Up Cheesesteak Lounge</strong>.</p>
        <p className="mt-3">Confirm the exact name and whether the lounge is a separate identity. Ask Alonzo to mark the two requested window panes on a current truck photo before changing scope or price.</p>
      </section>
      <section className="rounded-2xl border bg-white p-5">
        <h2 className="text-xl font-bold">Current quote</h2>
        <p className="mt-3"><strong>$2,320</strong> · $1,160 deposit and $1,160 at completion.</p>
        <p className="mt-2">Passenger side and hood only. Tailgate and window graphics are excluded. No online payment link.</p>
        <p className="mt-3 font-semibold">Deposit and proof approval: not confirmed.</p>
        <p className="mt-2 text-sm text-slate-600">Reference from the November 30 handoff; check the BWB record for current status.</p>
      </section>
    </div>
    <section className="rounded-2xl border bg-white p-5">
      <h2 className="text-xl font-bold">Brand files to review together</h2>
      <p className="mt-2 text-slate-600">Ask what Alonzo already has before recommending additional branding work.</p>
      <ul className="mt-3 list-disc space-y-1 pl-5"><li>Lounge name and existing logo or source artwork</li><li>Menu, food photos, and permission to use them</li><li>Colors, type, and logos used across the lounge and water ice</li><li>Website, social handles, and contact details for the truck</li></ul>
      <p className="mt-4 rounded-lg bg-slate-100 p-3 text-sm">This page is an owner guide. Brand inventory and customer login are not connected yet. Upload project files in the existing BWB quote record.</p>
    </section>
  <p className="text-sm"><a className="underline" href="https://phillymeup.slapwrapz.com/phillymeup/staff" target="_blank" rel="noreferrer">Open restaurant staff order queue</a> · Separate staff PIN required.</p>
  </main>;
}
