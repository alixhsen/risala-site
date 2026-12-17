import { Link } from 'react-router-dom';
import { ArrowLeft, HeartHandshake, Phone } from 'lucide-react';
import { LOGO } from '../lib/brand.js';
import useCountUp from '../hooks/useCountUp.js';

function Fact({ value, label, Icon }) {
  const [ref, display] = useCountUp(value);
  return (
    <div ref={ref} className="hero-fact">
      <span className="hero-fact-icon"><Icon size={20} aria-hidden="true" /></span>
      <span className="hero-fact-text">
        <strong>{display}</strong>
        <span>{label}</span>
      </span>
    </div>
  );
}

// Official hero: a deep green institutional band with the association's seal
// and name, the mission statement, and the team photo shown in full (never
// cropped or shaded - some members were lost under a background treatment in
// an earlier version). A white key-facts bar closes the band: the emergency
// line first, then the figures set in the site settings.
export default function Hero({ settings, stats = [] }) {
  const name = settings.line1 || settings.site_name;
  const eyebrowLines = [settings.line2, settings.line3].filter(Boolean);

  return (
    <section className="hero" id="home">
      <div className="hero-pattern" aria-hidden="true" />
      <div className="wrap hv">
        <div className="hv-text">
          <div className="hv-seal">
            <span className="hv-seal-mark"><img src={settings.logo_url || LOGO} alt="" /></span>
            <span className="hv-seal-lines">
              <strong>{name}</strong>
              {eyebrowLines.map((line) => <span key={line}>{line}</span>)}
            </span>
          </div>

          <h1>
            رسالتنا خدمة الإنسان
            <span>جاهزيةٌ دائمة، عطاءٌ مستمر، ومسؤولية</span>
          </h1>

          <p className="hv-lead">
            المنصة الرسمية لمتابعة مهامنا وأنشطتنا وأخبارنا، والتواصل المباشر مع الفريق.
          </p>

          <div className="hv-actions">
            <a className="btn gold" href="#services">خدماتنا <ArrowLeft size={16} aria-hidden="true" /></a>
            <Link className="btn ghost-dark" to="/contact?kind=volunteer">
              <HeartHandshake size={16} aria-hidden="true" /> تطوّع معنا
            </Link>
          </div>
        </div>

        <figure className="hv-figure">
          <div className="hv-frame">
            <div className={`hv-photo${settings.hero_url ? '' : ' fallback'}`}>
              {settings.hero_url && <img src={settings.hero_url} alt={`فريق ${name} في الميدان`} />}
            </div>
          </div>
          <div className="hv-live">
            <span className="hv-live-dot" aria-hidden="true" />
            <strong>24/7</strong>
            <span>جاهزية دائمة</span>
          </div>
        </figure>
      </div>

      {(settings.phone || stats.length > 0) && (
        <div className="wrap hero-facts-wrap">
          <div className={`hero-facts n-${stats.length + (settings.phone ? 1 : 0)}`}>
            {settings.phone && (
              <a className="hero-fact hero-fact-call" href={`tel:${settings.phone}`}>
                <span className="hero-fact-icon"><Phone size={20} aria-hidden="true" /></span>
                <span className="hero-fact-text">
                  <bdi>{settings.phone}</bdi>
                  <span>الطوارئ على مدار الساعة</span>
                </span>
              </a>
            )}
            {stats.map(([n, label, Icon]) => <Fact key={label} value={n} label={label} Icon={Icon} />)}
          </div>
        </div>
      )}
    </section>
  );
}
