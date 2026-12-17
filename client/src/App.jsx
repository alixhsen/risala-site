import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Routes, Route } from 'react-router-dom';
import { api } from './lib/api.js';
import SiteLayout from './components/SiteLayout.jsx';
import Home from './pages/Home.jsx';
import About from './pages/About.jsx';
import Team from './pages/Team.jsx';
import Missions from './pages/Missions.jsx';
import MissionDetail from './pages/MissionDetail.jsx';
import Activities from './pages/Activities.jsx';
import News from './pages/News.jsx';
import PostDetail from './pages/PostDetail.jsx';
import Gallery from './pages/Gallery.jsx';
import Contact from './pages/Contact.jsx';
import BloodDonation from './pages/BloodDonation.jsx';

// The admin panel (and its PDF, image and chart libraries) loads only when
// someone opens /admin, so public visitors never download it.
const AdminLayout = lazy(() => import('./components/AdminLayout.jsx'));
const Login = lazy(() => import('./pages/admin/Login.jsx'));
const Dashboard = lazy(() => import('./pages/admin/Dashboard.jsx'));
const Posts = lazy(() => import('./pages/admin/Posts.jsx'));
const PostEditor = lazy(() => import('./pages/admin/PostEditor.jsx'));
const MissionTypesAdmin = lazy(() => import('./pages/admin/MissionTypesAdmin.jsx'));
const Reports = lazy(() => import('./pages/admin/Reports.jsx'));
const YearlyReport = lazy(() => import('./pages/admin/YearlyReport.jsx'));
const MemberReports = lazy(() => import('./pages/admin/MemberReports.jsx'));
const InventoryReport = lazy(() => import('./pages/admin/InventoryReport.jsx'));
const InventoryAdmin = lazy(() => import('./pages/admin/InventoryAdmin.jsx'));
const InventoryUnitsAdmin = lazy(() => import('./pages/admin/InventoryUnitsAdmin.jsx'));
const InventoryCategoriesAdmin = lazy(() => import('./pages/admin/InventoryCategoriesAdmin.jsx'));
const InventoryAssetsAdmin = lazy(() => import('./pages/admin/InventoryAssetsAdmin.jsx'));
const AmbulanceFinanceAdmin = lazy(() => import('./pages/admin/AmbulanceFinanceAdmin.jsx'));
const AmbulanceCategoriesAdmin = lazy(() => import('./pages/admin/AmbulanceCategoriesAdmin.jsx'));
const AmbulanceAssetsAdmin = lazy(() => import('./pages/admin/AmbulanceAssetsAdmin.jsx'));
const ScheduleAdmin = lazy(() => import('./pages/admin/ScheduleAdmin.jsx'));
const BloodDonationsAdmin = lazy(() => import('./pages/admin/BloodDonationsAdmin.jsx'));
const BloodDonorsAdmin = lazy(() => import('./pages/admin/BloodDonorsAdmin.jsx'));
const CommunityDonationsAdmin = lazy(() => import('./pages/admin/CommunityDonationsAdmin.jsx'));
const DonationItemTypesAdmin = lazy(() => import('./pages/admin/DonationItemTypesAdmin.jsx'));
const DocumentsAdmin = lazy(() => import('./pages/admin/DocumentsAdmin.jsx'));
const DocumentFill = lazy(() => import('./pages/admin/DocumentFill.jsx'));
const UsageAdmin = lazy(() => import('./pages/admin/UsageAdmin.jsx'));
const LoanedItemsAdmin = lazy(() => import('./pages/admin/LoanedItemsAdmin.jsx'));
const ServiceTypesAdmin = lazy(() => import('./pages/admin/ServiceTypesAdmin.jsx'));
const ServiceLogsAdmin = lazy(() => import('./pages/admin/ServiceLogsAdmin.jsx'));
const TeamAdmin = lazy(() => import('./pages/admin/TeamAdmin.jsx'));
const GalleryAdmin = lazy(() => import('./pages/admin/GalleryAdmin.jsx'));
const Generator = lazy(() => import('./pages/admin/Generator.jsx'));
const Messages = lazy(() => import('./pages/admin/Messages.jsx'));
const Settings = lazy(() => import('./pages/admin/Settings.jsx'));
const Users = lazy(() => import('./pages/admin/Users.jsx'));
const EquipmentDashboard = lazy(() => import('./pages/admin/equipment/EquipmentDashboard.jsx'));
const EquipmentCustody = lazy(() => import('./pages/admin/equipment/EquipmentCustody.jsx'));
const EquipmentIssue = lazy(() => import('./pages/admin/equipment/EquipmentIssue.jsx'));
const EquipmentTypes = lazy(() => import('./pages/admin/equipment/EquipmentTypes.jsx'));
const EquipmentLog = lazy(() => import('./pages/admin/equipment/EquipmentLog.jsx'));
const EquipmentReports = lazy(() => import('./pages/admin/equipment/EquipmentReports.jsx'));

// Site-wide settings (name, logo, phone…) loaded once and shared everywhere.
const SettingsContext = createContext({ settings: {}, reload: () => {} });
export const useSettings = () => useContext(SettingsContext);

// Small data-loading hook: { data, error, loading, reload }.
// Only the latest request may set the state: when `path` changes quickly
// (filters, paging) an older, slower answer must not overwrite the newer one.
export function useLoad(path, fallback) {
  const [state, setState] = useState({ data: fallback, error: '', loading: true });
  const latest = useRef(0);
  const reload = useCallback(() => {
    const id = ++latest.current;
    if (!path) { setState({ data: fallback, error: '', loading: false }); return; }
    setState((s) => (s.loading ? s : { ...s, loading: true }));
    api(path)
      .then((data) => { if (id === latest.current) setState({ data, error: '', loading: false }); })
      .catch((err) => { if (id === latest.current) setState((s) => ({ ...s, error: err.message, loading: false })); });
  }, [path]);
  useEffect(() => { reload(); return () => { latest.current += 1; }; }, [reload]);
  return { ...state, reload };
}

export default function App() {
  const [settings, setSettings] = useState({});
  const reload = useCallback(() => {
    api('/public/settings').then(setSettings).catch(() => {});
  }, []);
  useEffect(() => { reload(); }, [reload]);

  return (
    <SettingsContext.Provider value={{ settings, reload }}>
      <Suspense fallback={<div className="admin-loading"><span className="loader" /> جارٍ التحميل…</div>}>
      <Routes>
        <Route element={<SiteLayout />}>
          <Route path="/" element={<Home />} />
          <Route path="/about" element={<About />} />
          <Route path="/team" element={<Team />} />
          <Route path="/missions" element={<Missions />} />
          <Route path="/missions/:id" element={<MissionDetail />} />
          <Route path="/activities" element={<Activities />} />
          <Route path="/activities/:id" element={<PostDetail category="activity" />} />
          <Route path="/news" element={<News />} />
          <Route path="/news/:id" element={<PostDetail category="news" />} />
          <Route path="/gallery" element={<Gallery />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/blood-donation" element={<BloodDonation />} />
        </Route>
        <Route path="/admin/login" element={<Login />} />
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<Dashboard />} />
          <Route path="posts" element={<Posts />}>
            <Route path="new" element={<PostEditor />} />
            <Route path=":id" element={<PostEditor />} />
          </Route>
          <Route path="mission-types" element={<MissionTypesAdmin />} />
          <Route path="reports" element={<Reports />} />
          <Route path="yearly-report" element={<YearlyReport />} />
          <Route path="member-reports" element={<MemberReports />} />
          <Route path="inventory-report" element={<InventoryReport />} />
          <Route path="inventory" element={<InventoryAdmin />} />
          <Route path="inventory-assets" element={<InventoryAssetsAdmin />} />
          <Route path="ambulance-finance" element={<AmbulanceFinanceAdmin />} />
          <Route path="ambulance-categories" element={<AmbulanceCategoriesAdmin />} />
          <Route path="ambulance-assets" element={<AmbulanceAssetsAdmin />} />
          <Route path="inventory-units" element={<InventoryUnitsAdmin />} />
          <Route path="inventory-categories" element={<InventoryCategoriesAdmin />} />
          <Route path="inventory-usage" element={<UsageAdmin />} />
          <Route path="loaned-items" element={<LoanedItemsAdmin />} />
          <Route path="service-types" element={<ServiceTypesAdmin />} />
          <Route path="service-logs" element={<ServiceLogsAdmin />} />
          <Route path="schedule" element={<ScheduleAdmin />} />
          <Route path="blood-donations" element={<BloodDonationsAdmin />} />
          <Route path="blood-donors" element={<BloodDonorsAdmin />} />
          <Route path="community-donations" element={<CommunityDonationsAdmin />} />
          <Route path="donation-item-types" element={<DonationItemTypesAdmin />} />
          <Route path="documents" element={<DocumentsAdmin />} />
          <Route path="documents/fill/:templateId" element={<DocumentFill />} />
          <Route path="equipment" element={<EquipmentDashboard />} />
          <Route path="equipment-custody" element={<EquipmentCustody />} />
          <Route path="equipment-issue" element={<EquipmentIssue />} />
          <Route path="equipment-types" element={<EquipmentTypes />} />
          <Route path="equipment-log" element={<EquipmentLog />} />
          <Route path="equipment-reports" element={<EquipmentReports />} />
          <Route path="team" element={<TeamAdmin />} />
          <Route path="gallery" element={<GalleryAdmin />} />
          <Route path="generator" element={<Generator />} />
          <Route path="messages" element={<Messages />} />
          <Route path="settings" element={<Settings />} />
          <Route path="users" element={<Users />} />
        </Route>
        <Route path="*" element={<SiteLayout notFound />} />
      </Routes>
      </Suspense>
    </SettingsContext.Provider>
  );
}
