import MomentumWorkContext from '@/components/admin/MomentumWorkContext';
import WorkspaceIntroductionPreview from '@/components/admin/WorkspaceIntroductionPreview';
import { Component, type ErrorInfo, type ReactNode, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import type { Session } from '@supabase/supabase-js';
import { BadgeCheck, BriefcaseBusiness, ExternalLink, LogOut, Megaphone, Network, RefreshCw, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import CompassionMinistriesWorkspace from '@/components/admin/CompassionMinistriesWorkspace';
import BlueWoodsMarketingWorkspace, { type BlueWoodsMarketingSectionId } from '@/components/admin/BlueWoodsMarketingWorkspace';
import ClientCrmDirectory from '@/components/admin/ClientCrmDirectory';
import PricingCalculatorSandbox from '@/components/admin/PricingCalculatorSandbox';
import BillsExpenses from '@/components/admin/BillsExpenses';
import StaticClingMaterialCosts from '@/components/admin/StaticClingMaterialCosts';
import ReferralTree from '@/components/admin/ReferralTree';
import RepOnboardingPromptCard from '@/components/admin/RepOnboardingPromptCard';
import VideoInstructionReview from '@/components/admin/VideoInstructionReview';
import ProductionHub from '@/components/admin/ProductionHub';
import BusinessCardNetworking from '@/components/admin/BusinessCardNetworking';
import WhatsAppSalesInbox from '@/components/admin/WhatsAppSalesInbox';
import StaffFeed from '@/components/StaffFeed';
import { supabase } from '@/lib/supabase';
import { runMobileTouchAction } from '@/lib/mobileTouch';
import { clearClientAuthStorage, isClientForceLoggedOut, markClientForceLoggedOut } from '@/lib/repTracking';
import AdminStatus from './AdminStatus';
import StickerStoreSettings from '@/components/admin/StickerStoreSettings';
import BingoBeatLibrary from '@/components/admin/BingoBeatLibrary';
import MyProjects from '@/components/admin/MyProjects';
import GenXStoryInbox from '@/components/admin/GenXStoryInbox';

interface AdminUser {
  id: string;
  auth_user_id: string;
  email: string;
  display_name: string | null;
  role: 'owner_admin' | 'staff' | 'sales_rep' | 'rep_manager';
  rep_slug: string | null;
  is_active: boolean;
}

const blueWoodsMarketingSections: BlueWoodsMarketingSectionId[] = [
  'monthly-expenses', 'momentum', 'overview', 'master-front-end', 'partners', 'brands', 'website-seo', 'social-media', 'podcasts',
  'content-calendar', 'marketing', 'lead-campaigns', 'email-leads', 'content', 'partnerships', 'events', 'tasks', 'files', 'settings'
];

const formatRole = (role: AdminUser['role']) =>
  role
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');

class PricingSandboxErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Pricing sandbox render failed:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <Card>
          <CardHeader>
            <CardTitle>Pricing Sandbox</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-slate-600">
              Pricing sandbox data is unavailable. Phase 3 pricing RPCs may not be installed yet.
            </p>
          </CardContent>
        </Card>
      );
    }

    return this.props.children;
  }
}

const Admin = () => {
  const [session, setSession] = useState<Session | null>(null);
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [signingOut, setSigningOut] = useState(false);
  const [pendingApprovalCount, setPendingApprovalCount] = useState(0);
  const [pendingWhatsAppCount, setPendingWhatsAppCount] = useState(0);
  const [approvalsLoading, setApprovalsLoading] = useState(true);
  const location = useLocation();
  const navigate = useNavigate();

  const authUserIdRef = useRef<string | null>(null);
  const authGenerationRef = useRef(0);

  const loadAdminUser = async () => {
    const generation = ++authGenerationRef.current;
    setLoading(true);
    setError('');

    if (isClientForceLoggedOut()) {
      setSession(null);
      setAdminUser(null);
      setLoading(false);
      return;
    }

    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();

    if (sessionError) {
      setError(sessionError.message);
      setSession(null);
      setAdminUser(null);
      setLoading(false);
      return;
    }

    if (generation !== authGenerationRef.current) return;
    const activeSession = sessionData.session;
    authUserIdRef.current = activeSession?.user.id ?? null;
    setSession(activeSession);

    if (!activeSession) {
      setAdminUser(null);
      setLoading(false);
      return;
    }

    const { data, error: adminError } = await supabase.rpc('get_current_admin_user');

    if (generation !== authGenerationRef.current) return;
    if (adminError) {
      setError(adminError.message);
      setAdminUser(null);
      setLoading(false);
      return;
    }

    setAdminUser((data?.[0] as AdminUser | undefined) ?? null);
    setLoading(false);
  };

  useEffect(() => {
    void loadAdminUser();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      const nextUserId = nextSession?.user.id ?? null;
      // Supabase emits SIGNED_IN again on tab focus. Keep every child form mounted
      // when the identity is unchanged; the client refreshes its own access token.
      if (nextUserId && nextUserId === authUserIdRef.current && !isClientForceLoggedOut()) {
        setSession(nextSession);
        return;
      }
      ++authGenerationRef.current;
      authUserIdRef.current = nextUserId;
      setSession(nextSession);
      setAdminUser(null);
      setLoading(Boolean(nextSession));
      if (timer) clearTimeout(timer);
      if (nextSession) {
        timer = setTimeout(() => { void loadAdminUser(); }, 0);
      }
    });
    return () => {
      ++authGenerationRef.current;
      if (timer) clearTimeout(timer);
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!adminUser || adminUser.role === 'sales_rep' || adminUser.role === 'rep_manager') return;

    const loadApprovalCount = async () => {
      setApprovalsLoading(true);
      const [{ data, error: approvalError }, { count: whatsappCount }] = await Promise.all([
        supabase.rpc('list_admin_rep_page_ideas_v1', { p_rep_slug: null }),
        supabase.from('whatsapp_outbound_approvals').select('id', { count: 'exact', head: true }).eq('status', 'pending')
      ]);
      if (!approvalError) {
        setPendingApprovalCount((data ?? []).filter((idea: { status?: string }) => idea.status === 'pending_review').length);
      }
      setPendingWhatsAppCount(whatsappCount || 0);
      setApprovalsLoading(false);
    };

    void loadApprovalCount();
    const refreshApprovals = () => void loadApprovalCount();
    window.addEventListener('bwb-approvals-updated', refreshApprovals);
    return () => window.removeEventListener('bwb-approvals-updated', refreshApprovals);
  }, [adminUser]);

  const handleLogout = () => {
    setSigningOut(true);
    markClientForceLoggedOut();
    clearClientAuthStorage();
    window.location.assign('/logout');
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-5 text-slate-700">
        <div className="flex items-center gap-3 text-sm font-medium">
          <RefreshCw className="h-4 w-4 animate-spin" />
          Checking admin access...
        </div>
      </div>
    );
  }

  if (!session) {
    const redirect = encodeURIComponent(`${location.pathname}${location.search}`);
    return <Navigate to={`/login?redirect=${redirect}`} replace />;
  }

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-5">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>Admin access check failed</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-slate-600">{error}</p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button onClick={() => void loadAdminUser()}>Try Again</Button>
              <Button variant="outline" onClick={handleLogout} onTouchEnd={(event) => runMobileTouchAction(event, () => void handleLogout())} disabled={signingOut}>
                <LogOut className="mr-2 h-4 w-4" />
                {signingOut ? 'Signing out...' : 'Log Out'}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!adminUser) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-5">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>Access not approved.</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-slate-600">
              You are signed in, but this account is not approved for the Blue Woods admin CRM.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button variant="outline" asChild>
                <Link to="/">Back to Home</Link>
              </Button>
              <Button onClick={handleLogout} onTouchEnd={(event) => runMobileTouchAction(event, () => void handleLogout())} disabled={signingOut}>
                <LogOut className="mr-2 h-4 w-4" />
                {signingOut ? 'Signing out...' : 'Log Out'}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (adminUser.role === 'sales_rep' || adminUser.role === 'rep_manager') {
    return <Navigate to="/rep" replace />;
  }

  const canViewPricingSandbox = adminUser.role === 'owner_admin' || adminUser.role === 'staff';
  const routeParams = new URLSearchParams(location.search);
  const requestedTab = routeParams.get('tab');
  if (requestedTab === 'introduction' && adminUser.role === 'owner_admin') {
    return <WorkspaceIntroductionPreview />;
  }

  const requestedMarketingSection = routeParams.get('section');
  const selectedClientWorkspace = routeParams.get('client');
  const selectedProject = routeParams.get('project');
  if (requestedTab === 'marketing' && requestedMarketingSection === 'genx-yurstory' && adminUser.role === 'owner_admin') {
    return <Navigate to="/admin?tab=projects&project=genx-yurstory" replace />;
  }
  const activeMarketingSection: BlueWoodsMarketingSectionId = blueWoodsMarketingSections.includes(requestedMarketingSection as BlueWoodsMarketingSectionId)
    ? requestedMarketingSection as BlueWoodsMarketingSectionId
    : 'master-front-end';
  const canViewBills = adminUser.role === 'owner_admin';
  const activeTab = requestedTab === 'bills' && canViewBills ? 'bills' : requestedTab === 'projects' && adminUser.role === 'owner_admin' ? 'projects' : requestedTab === 'stickers' && adminUser.role === 'owner_admin' ? 'stickers' : requestedTab === 'marketing'
    ? 'owner-marketing'
    : requestedTab === 'clients'
    ? 'clients'
    : routeParams.has('rep') || requestedTab === 'reps'
      ? 'rep-onboarding'
      : requestedTab === 'quotes'
        ? 'quote-requests'
        : requestedTab === 'pricing'
          ? 'pricing-sandbox'
          : requestedTab === 'video-reviews'
            ? 'video-reviews'
          : requestedTab === 'production'
              ? 'production'
              : requestedTab === 'networking'
                ? 'networking'
              : requestedTab === 'whatsapp'
                ? 'whatsapp'
              : 'staff-feed';

  const changeAdminTab = (nextTab: string) => {
    const nextParams = new URLSearchParams(location.search);
    const tabValue = nextTab === 'bills' && canViewBills ? 'bills' : nextTab === 'projects' ? 'projects' : nextTab === 'stickers' ? 'stickers' : nextTab === 'owner-marketing'
      ? 'marketing'
      : nextTab === 'clients'
      ? 'clients'
      : nextTab === 'rep-onboarding'
        ? 'reps'
        : nextTab === 'quote-requests'
          ? 'quotes'
          : nextTab === 'pricing-sandbox'
            ? 'pricing'
            : nextTab === 'video-reviews'
              ? 'video-reviews'
              : nextTab === 'production'
                ? 'production'
                : nextTab === 'networking'
                  ? 'networking'
                : nextTab === 'whatsapp'
                  ? 'whatsapp'
                : 'social';
    nextParams.set('tab', tabValue);
    nextParams.delete('section');
    nextParams.delete('project');
    if (nextTab !== 'clients') nextParams.delete('client');
    if (nextTab !== 'rep-onboarding') {
      nextParams.delete('rep');
      nextParams.delete('approvals');
    }
    navigate({ pathname: '/admin', search: `?${nextParams.toString()}` });
  };

  const openApprovals = () => {
    const nextParams = new URLSearchParams(location.search);
    nextParams.set('tab', 'reps');
    nextParams.set('approvals', '1');
    nextParams.delete('rep');
    navigate({ pathname: '/admin', search: `?${nextParams.toString()}` });
  };

  const openOwnerDestination = (tab: string, section?: string) => {
    const nextParams = new URLSearchParams();
    nextParams.set('tab', tab);
    if (section) nextParams.set('section', section);
    navigate({ pathname: '/admin', search: `?${nextParams.toString()}` });
  };

  const changeMarketingSection = (section: BlueWoodsMarketingSectionId) => {
    const nextParams = new URLSearchParams(location.search);
    nextParams.set('tab', 'marketing');
    nextParams.set('section', section);
    nextParams.delete('client');
    nextParams.delete('rep');
    nextParams.delete('approvals');
    navigate({ pathname: '/admin', search: `?${nextParams.toString()}` });
  };

  const openCompassionWorkspace = () => {
    navigate({ pathname: '/admin', search: '?tab=clients&client=compassion-ministries' });
  };

  const openClientCrm = () => {
    navigate({ pathname: '/admin', search: '?tab=clients' });
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="border-b border-slate-200 bg-white px-4 py-3 md:px-8">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase text-slate-500">Blue Woods Admin</p>
            <p className="text-sm text-slate-800">
              {adminUser.display_name || adminUser.email} · {formatRole(adminUser.role)}
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={handleLogout} onTouchEnd={(event) => runMobileTouchAction(event, () => void handleLogout())} disabled={signingOut}>
            <LogOut className="mr-2 h-4 w-4" />
            {signingOut ? 'Signing out...' : 'Log Out'}
          </Button>
        </div>
      </div>
      {adminUser.role === 'owner_admin' && (
        <div className="border-b border-slate-800 bg-slate-950 px-4 py-3 text-white md:px-8">
          <div className="mx-auto max-w-7xl">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><p className="mb-2 text-[10px] font-black uppercase tracking-[0.16em] text-cyan-300">Owner Command Center</p><Link className="text-sm font-semibold text-cyan-200 underline" to="/admin?tab=introduction">Workspace Introduction</Link></div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              <Button variant="outline" asChild className="justify-start border-white/20 bg-white/10 text-white hover:bg-white hover:text-slate-950">
                <Link to="/"><ExternalLink className="mr-2 h-4 w-4" />Main Website</Link>
              </Button>
              <Button variant="outline" onClick={() => openOwnerDestination('projects')} className={`justify-start border-white/20 hover:bg-white hover:text-slate-950 ${activeTab === 'projects' ? 'bg-white text-slate-950' : 'bg-white/10 text-white'}`}>
                <BriefcaseBusiness className="mr-2 h-4 w-4" />My Projects
              </Button>
              <Button variant="outline" onClick={() => openOwnerDestination('marketing')} className={`justify-start border-white/20 hover:bg-white hover:text-slate-950 ${activeTab === 'owner-marketing' ? 'bg-white text-slate-950' : 'bg-white/10 text-white'}`}>
                <Megaphone className="mr-2 h-4 w-4" />Marketing
              </Button>
              <Button variant="outline" onClick={() => openOwnerDestination('marketing', 'momentum')} className={`justify-start border-white/20 hover:bg-white hover:text-slate-950 ${activeTab === 'owner-marketing' && activeMarketingSection === 'momentum' ? 'bg-white text-slate-950' : 'bg-white/10 text-white'}`}>
                <BadgeCheck className="mr-2 h-4 w-4" />Momentum
              </Button>
              <Button variant="outline" onClick={() => openOwnerDestination('networking')} className="justify-start border-white/20 bg-white/10 text-white hover:bg-white hover:text-slate-950">
                <Network className="mr-2 h-4 w-4" />Networking
              </Button>
              <Button variant="outline" onClick={() => openOwnerDestination('clients')} className="justify-start border-white/20 bg-white/10 text-white hover:bg-white hover:text-slate-950">
                <BriefcaseBusiness className="mr-2 h-4 w-4" />Clients
              </Button>
              <Button variant="outline" onClick={() => openOwnerDestination('quotes')} className="col-span-2 justify-start border-white/20 bg-white/10 text-white hover:bg-white hover:text-slate-950 sm:col-span-1">
                <BadgeCheck className="mr-2 h-4 w-4" />Quotes
              </Button>
            </div>
          </div>
        </div>
      )}
      <div className="mx-auto min-w-0 max-w-7xl overflow-x-hidden px-3 py-4 sm:px-4 sm:py-6 md:px-8">
        <Tabs value={activeTab} onValueChange={changeAdminTab} className="space-y-5">
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
            <TabsList className="flex h-auto w-full max-w-5xl overflow-x-auto">
              {adminUser.role === 'owner_admin' && <TabsTrigger value="projects" className="min-h-11 min-w-max flex-1 px-3">My Projects</TabsTrigger>}
              <TabsTrigger value="clients" className="min-h-11 min-w-max flex-1 px-3">Clients</TabsTrigger>
              <TabsTrigger value="staff-feed" className="min-h-11 min-w-max flex-1 px-3">Staff Feed</TabsTrigger>
              {/* Video Instructions is archived: its direct route and records remain available for restoration. */}
              <TabsTrigger value="quote-requests" className="min-h-11 min-w-max flex-1 px-3">Quote Requests</TabsTrigger>
              <TabsTrigger value="rep-onboarding" className="min-h-11 min-w-max flex-1 px-3">Reps</TabsTrigger>
              {adminUser.role === 'owner_admin' && <TabsTrigger value="stickers" className="min-h-11 min-w-max flex-1 px-3">Sticker Store</TabsTrigger>}
              <TabsTrigger value="production" className="min-h-11 min-w-max flex-1 px-3">Production</TabsTrigger>
              <TabsTrigger value="networking" className="min-h-11 min-w-max flex-1 px-3">Networking</TabsTrigger>
              <TabsTrigger value="whatsapp" className="min-h-11 min-w-max flex-1 gap-2 px-3">WhatsApp{pendingWhatsAppCount > 0 && <span className="rounded-full bg-amber-300 px-2 py-0.5 text-[10px] font-black text-amber-950">{pendingWhatsAppCount}</span>}</TabsTrigger>
              {canViewBills && <TabsTrigger value="bills" className="min-h-11 min-w-max flex-1 px-3">Bills &amp; Expenses</TabsTrigger>}
              {canViewPricingSandbox && (
                <TabsTrigger value="pricing-sandbox" className="min-h-11 min-w-max flex-1 px-3">Pricing Sandbox</TabsTrigger>
              )}
            </TabsList>
            <button
              type="button"
              onClick={openApprovals}
              className={`flex min-h-12 w-full touch-manipulation items-center justify-center gap-2 rounded-lg border-2 px-4 py-2 text-sm font-black shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-offset-2 lg:w-auto ${pendingApprovalCount > 0 ? 'border-red-700 bg-red-600 text-white focus-visible:ring-red-300' : 'border-emerald-700 bg-emerald-500 text-emerald-950 focus-visible:ring-emerald-300'}`}
              aria-label={pendingApprovalCount > 0 ? `${pendingApprovalCount} approvals pending` : 'Approvals are all clear'}
            >
              {pendingApprovalCount > 0 ? <ShieldAlert className="h-5 w-5" /> : <BadgeCheck className="h-5 w-5" />}
              {approvalsLoading ? 'Checking Approvals...' : pendingApprovalCount > 0 ? `Approvals · ${pendingApprovalCount} Pending` : 'Approvals · All Clear'}
            </button>
          </div>

          {routeParams.get('momentumTask') && !(activeTab==='owner-marketing' && activeMarketingSection==='momentum') && <MomentumWorkContext taskId={routeParams.get('momentumTask')!}/>}
          {adminUser.role === 'owner_admin' && <TabsContent value="projects" className="mt-0">
            {selectedProject === 'genx-yurstory' ? <div className="space-y-4">
              <Button asChild variant="outline"><Link to="/admin?tab=projects">Back to My Projects</Link></Button>
              <GenXStoryInbox />
            </div> : selectedProject === 'bingobeat' ? <div className="space-y-4">
              <Button asChild variant="outline"><Link to="/admin?tab=projects">Back to My Projects</Link></Button>
              <BingoBeatLibrary key={adminUser.auth_user_id} ownerId={adminUser.auth_user_id} />
            </div> : <MyProjects />}
          </TabsContent>}
          <TabsContent value="clients" className="mt-0">
            {selectedClientWorkspace === 'compassion-ministries' ? (
              <div className="space-y-4">
                <Button variant="outline" onClick={openClientCrm}>Back to Client CRM</Button>
                <CompassionMinistriesWorkspace initialSection="dashboard" />
              </div>
            ) : (
              <ClientCrmDirectory onOpenCompassionWorkspace={openCompassionWorkspace} />
            )}
          </TabsContent>

          <TabsContent value="owner-marketing" className="mt-0">
            <BlueWoodsMarketingWorkspace adminUserId={adminUser.id} canReviewPodcastSubmissions={adminUser.role === 'owner_admin'} initialSection={activeMarketingSection} onSectionChange={changeMarketingSection} />
          </TabsContent>

          {adminUser.role === 'owner_admin' && <TabsContent value="stickers" className="mt-0"><StickerStoreSettings /></TabsContent>}
          <TabsContent value="staff-feed" className="mt-0">
            <StaffFeed />
          </TabsContent>

          <TabsContent value="video-reviews" className="mt-0">
            <VideoInstructionReview currentAdminRole={adminUser.role} />
          </TabsContent>

          <TabsContent value="quote-requests" className="mt-0">
            <AdminStatus key={adminUser.id} enableBulkActions currentAdminRole={adminUser.role} currentAdminUserId={adminUser.id} />
          </TabsContent>

          <TabsContent value="rep-onboarding" className="mt-0">
            {adminUser.role === 'owner_admin' && <ReferralTree />}
            <RepOnboardingPromptCard />
          </TabsContent>

          <TabsContent value="production" className="mt-0">
            <ProductionHub />
          </TabsContent>

          <TabsContent value="networking" className="mt-0">
            <BusinessCardNetworking adminUserId={adminUser.id} />
          </TabsContent>

          <TabsContent value="whatsapp" className="mt-0">
            <WhatsAppSalesInbox />
          </TabsContent>

          {canViewBills && <TabsContent value="bills" className="mt-0"><BillsExpenses key={adminUser.id} /></TabsContent>}
          {canViewPricingSandbox && (
            <TabsContent value="pricing-sandbox" className="mt-0 space-y-5">
              <StaticClingMaterialCosts />
              <PricingSandboxErrorBoundary>
                <PricingCalculatorSandbox />
              </PricingSandboxErrorBoundary>
            </TabsContent>
          )}
        </Tabs>
      </div>
    </div>
  );
};

export default Admin;
