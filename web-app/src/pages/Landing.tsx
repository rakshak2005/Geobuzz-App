import { Brand, Button } from '../components/ui';
import { TileMap } from '../components/TileMap';

// Marketing page. Deliberately restrained: editorial typography, one accent,
// product photography replaced with a live map panel so it stays honest.

const markers = [
  { id: 'home', lat: 12.9716, lng: 77.5946, label: 'Home', radius: 180, color: '#14563F' },
  { id: 'work', lat: 12.9784, lng: 77.6408, label: 'Studio', radius: 140, color: '#AD5F39' },
];

const features = [
  {
    n: '01',
    title: 'Places, not apps',
    body: 'Pin the addresses that shape your day — home, studio, the gym, a friend’s street — and choose what each one should mean.',
  },
  {
    n: '02',
    title: 'Actions that stay quiet',
    body: 'Silence the phone as you walk in. Start a reminder as you leave. No dashboards to check, no notifications asking for permission.',
  },
  {
    n: '03',
    title: 'Private by construction',
    body: 'Geofences are evaluated on your device. Your precise location is never sold, profiled or shipped to an ad network.',
  },
];

export function Landing({ onEnter }: { onEnter: () => void }) {
  return (
    <div className="landing">
      <header className="landing__nav">
        <a className="landing__brand" href="#/">
          <span className="sidebar__mark">◈</span>
          <Brand />
        </a>
        <nav>
          <a href="#philosophy">Philosophy</a>
          <a href="#how">How it works</a>
          <a href="#privacy">Privacy</a>
        </nav>
        <div className="landing__nav-actions">
          <a className="btn btn--ghost btn--sm" href="#/signin">
            Sign in
          </a>
          <Button size="sm" onClick={onEnter}>
            Open the app
          </Button>
        </div>
      </header>

      <section className="hero">
        <div className="hero__copy">
          <p className="eyebrow">GeoBuzz · location automation</p>
          <h1>
            Your phone should know
            <br />
            <em>where it is.</em>
          </h1>
          <p className="hero__lede">
            GeoBuzz turns the places in your life into quiet routines. Arrive,
            leave, and the small things happen on their own — an alarm, a
            silenced phone, a note waiting for you.
          </p>
          <div className="hero__actions">
            <Button onClick={onEnter}>Start free</Button>
            <a className="btn btn--outline" href="#how">
              See how it works
            </a>
          </div>
          <dl className="hero__stats">
            <div>
              <dt>Evaluated</dt>
              <dd>On device</dd>
            </div>
            <div>
              <dt>Accuracy</dt>
              <dd>±8 m</dd>
            </div>
            <div>
              <dt>Clients</dt>
              <dd>Flutter · Web</dd>
            </div>
          </dl>
        </div>

        <div className="hero__panel">
          <div className="hero__panel-head">
            <div>
              <span className="eyebrow">Live geography</span>
              <h3>The places that matter</h3>
            </div>
            <span className="tag tag--forest">2 active</span>
          </div>
          <TileMap
            center={{ lat: 12.9745, lng: 77.618 }}
            zoom={13}
            markers={markers}
            height={330}
            interactive={false}
          />
          <div className="hero__panel-foot">
            <div>
              <strong>Studio · arrive</strong>
              <span>Silence until you leave</span>
            </div>
            <div>
              <strong>Home · leave</strong>
              <span>Reminder · take the keys</span>
            </div>
          </div>
        </div>
      </section>

      <section className="philosophy" id="philosophy">
        <div>
          <p className="eyebrow">A quieter kind of automation</p>
          <h2>
            We did not build another dashboard.
            <br />
            We built a habit.
          </h2>
        </div>
        <p>
          Most location apps ask you to watch them. GeoBuzz does the opposite:
          you set a place once, and the app disappears into the background. The
          interface is here for the two minutes a month you need to change
          something — and stays out of the way the rest of the time.
        </p>
      </section>

      <section className="features" id="how">
        {features.map((feature) => (
          <article key={feature.n}>
            <span className="features__n">{feature.n}</span>
            <h3>{feature.title}</h3>
            <p>{feature.body}</p>
          </article>
        ))}
      </section>

      <section className="quote" id="privacy">
        <blockquote>
          “A geofence should feel like a doorman who already knows you — present
          when needed, invisible otherwise.”
        </blockquote>
        <p>GeoBuzz design principle no. 3</p>
        <div className="quote__points">
          <span>No ad tracking</span>
          <span>No location resale</span>
          <span>Delete everything, anytime</span>
        </div>
      </section>

      <section className="cta">
        <div>
          <p className="eyebrow">Ready when you are</p>
          <h2>Put your routine on the map.</h2>
          <p>
            Free to start. Sign in with the same account you use in the mobile
            app and everything is already there.
          </p>
        </div>
        <div className="cta__actions">
          <Button onClick={onEnter}>Create an account</Button>
          <a className="btn btn--outline" href="#/signin">
            I already have one
          </a>
        </div>
      </section>

      <footer className="landing__footer">
        <Brand size="sm" />
        <span>© {new Date().getFullYear()} GeoBuzz. Built for the way you move.</span>
        <div>
          <a href="#/signin">Sign in</a>
          <a href="#privacy">Privacy</a>
        </div>
      </footer>
    </div>
  );
}
