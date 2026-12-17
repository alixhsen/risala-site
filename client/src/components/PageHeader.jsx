import { Link } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import Kicker from './Kicker.jsx';

// Shared banner for the inner pages: breadcrumb, kicker, title, lead line and
// an optional count. Every inner page opens the same way so the site reads as
// one official publication.
export default function PageHeader({ icon, kicker, title, lead, count, divider }) {
  return (
    <header className="page-header">
      <div className="page-header-pattern" aria-hidden="true" />
      <div className="wrap">
        <nav className="crumbs" aria-label="مسار التصفح">
          <Link to="/">الرئيسية</Link>
          <ChevronLeft size={14} aria-hidden="true" />
          <span aria-current="page">{title}</span>
        </nav>
        <Kicker icon={icon} light>{kicker}</Kicker>
        <h1>{title}</h1>
        {lead && <p className="page-header-lead">{lead}</p>}
        {divider && count && <span className="page-header-divider" aria-hidden="true" />}
        {count && <p className="page-header-count">{count}</p>}
      </div>
    </header>
  );
}
